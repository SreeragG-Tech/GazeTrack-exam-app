import cv2
import mediapipe as mp
import numpy as np
import json
import base64
import asyncio
import time
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

app = FastAPI(
    title="Online Exam AI Proctoring Suite",
    description="Real-time Face-Mesh & Posture metrics engine streaming over WebSockets."
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- MEDIAPE DATA PROCESSORS ---

def calculate_head_pose(face_landmarks, img_w, img_h):
    """
    Estimates Pitch, Yaw, and Roll using OpenCV Perspective-n-Point.
    """
    indices = [1, 152, 33, 263, 61, 291] # Nose, Chin, Left/Right Eye, Mouth Corners
    image_points = []
    for idx in indices:
        lm = face_landmarks.landmark[idx]
        image_points.append([lm.x * img_w, lm.y * img_h])
    image_points = np.array(image_points, dtype=np.float32)
    
    model_points = np.array([
        (0.0, 0.0, 0.0),             # Nose tip
        (0.0, -330.0, -65.0),        # Chin
        (-225.0, 170.0, -135.0),     # Left eye outer
        (225.0, 170.0, -135.0),      # Right eye outer
        (-150.0, -150.0, -125.0),    # Left mouth
        (150.0, -150.0, -125.0)      # Right mouth
    ], dtype=np.float32)
    
    focal_length = img_w
    center = (img_w / 2, img_h / 2)
    camera_matrix = np.array([
        [focal_length, 0, center[0]],
        [0, focal_length, center[1]],
        [0, 0, 1]
    ], dtype=np.float32)
    
    dist_coeffs = np.zeros((4, 1))
    success, rvec, tvec = cv2.solvePnP(
        model_points, image_points, camera_matrix, dist_coeffs, flags=cv2.SOLVEPNP_ITERATIVE
    )
    if not success:
        return 0.0, 0.0, 0.0
        
    rmat, _ = cv2.Rodrigues(rvec)
    sy = np.sqrt(rmat[0,0] * rmat[0,0] + rmat[1,0] * rmat[1,0])
    if sy >= 1e-6:
        x = np.arctan2(rmat[2,1], rmat[2,2])
        y = np.arctan2(-rmat[2,0], sy)
        z = np.arctan2(rmat[1,0], rmat[0,0])
    else:
        x = np.arctan2(-rmat[1,2], rmat[1,1])
        y = np.arctan2(-rmat[2,0], sy)
        z = 0
        
    return np.degrees(x), np.degrees(y), np.degrees(z)


def calculate_posture(pose_landmarks, img_w, img_h):
    """
    Analyzes shoulder slope alignment and depth coordinate for slouching detection.
    """
    if not pose_landmarks:
        return "Normal", 0.0, 0.0
    left_shoulder = pose_landmarks.landmark[11]
    right_shoulder = pose_landmarks.landmark[12]
    
    ls_y, rs_y = left_shoulder.y * img_h, right_shoulder.y * img_h
    ls_x, rs_x = left_shoulder.x * img_w, right_shoulder.x * img_w
    
    y_diff = abs(ls_y - rs_y)
    dist = np.sqrt((ls_x - rs_x)**2 + (ls_y - rs_y)**2) or 1
    slope = y_diff / dist
    avg_z = (left_shoulder.z + right_shoulder.z) / 2
    
    is_leaning = slope > 0.12
    is_slouching = avg_z < -0.42
    
    if is_leaning and is_slouching:
        return "Slouching & Leaning", slope, avg_z
    elif is_leaning:
        return "Leaning Left/Right", slope, avg_z
    elif is_slouching:
        return "Slouching Forward", slope, avg_z
    return "Normal", slope, avg_z


# --- WEBSOCKET REAL-TIME PROCTORING SERVER ---

@app.websocket("/ws/stream")
async def proctoring_stream(websocket: WebSocket):
    """
    WebSocket endpoint that captures frames from local cv2.VideoCapture(0),
    runs MediaPipe models, encodes resulting frames with drawn HUD overlays,
    and pushes metrics + frame base64 synchronously down the connection.
    """
    await websocket.accept()
    print("[WS Connected] Real-time client pipeline established.")
    
    # Initialize MediaPipe components
    mp_face_mesh = mp.solutions.face_mesh
    mp_pose = mp.solutions.pose
    mp_hands = mp.solutions.hands
    
    face_mesh = mp_face_mesh.FaceMesh(
        max_num_faces=1, refine_landmarks=True, min_detection_confidence=0.5
    )
    pose = mp_pose.Pose(min_detection_confidence=0.5)
    hands = mp_hands.Hands(min_detection_confidence=0.5, min_tracking_confidence=0.5)
    
    # Start Webcam Capture
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        err_msg = "[Error] Failed to initialize cv2.VideoCapture(0). Camera already in use or absent."
        print(err_msg)
        await websocket.send_json({"error": "Camera not accessible"})
        await websocket.close()
        return

    # Trackers
    face_lost_start = None
    look_away_start = None
    supporting_head_start = None
    
    face_visible = True
    gaze_status = "Center"
    posture = "Normal"
    attention_score = 100
    hands_visible = False
    hand_warning = "None"
    
    try:
        while cap.isOpened():
            success, frame = cap.read()
            if not success:
                await asyncio.sleep(0.01)
                continue
                
            frame = cv2.flip(frame, 1)
            h, w, c = frame.shape
            rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            
            face_results = face_mesh.process(rgb_frame)
            pose_results = pose.process(rgb_frame)
            hands_results = hands.process(rgb_frame)
            
            warnings = []
            now_time = time.time()
            
            # 1. Face Visibility Logic
            if face_results.multi_face_landmarks:
                face_visible = True
                face_lost_start = None
                face_landmarks = face_results.multi_face_landmarks[0]
                
                # Draw Face Bounding Box
                x_coords = [lm.x for lm in face_landmarks.landmark]
                y_coords = [lm.y for lm in face_landmarks.landmark]
                x_min, x_max = int(min(x_coords) * w), int(max(x_coords) * w)
                y_min, y_max = int(min(y_coords) * h), int(max(y_coords) * h)
                
                # Expand box slightly
                pad_x, pad_y = int((x_max - x_min) * 0.12), int((y_max - y_min) * 0.12)
                x_min, y_min = max(0, x_min - pad_x), max(0, y_min - pad_y)
                x_max, y_max = min(w, x_max + pad_x), min(h, y_max + pad_y)
                
                # Draw bounding box
                cv2.rectangle(frame, (x_min, y_min), (x_max, y_max), (46, 204, 113), 2)
                
                # 2. Gaze Orientation and Head Pose Detection
                pitch, yaw, roll = calculate_head_pose(face_landmarks, w, h)
                
                if yaw < -15.0:
                    gaze_status = "Looking Left"
                elif yaw > 15.0:
                    gaze_status = "Looking Right"
                else:
                    gaze_status = "Center"
                
                # Monitor sustain gaze looking away threshold (3.0s)
                if gaze_status != "Center":
                    if look_away_start is None:
                        look_away_start = now_time
                    elif now_time - look_away_start > 3.0:
                        warnings.append(f"Gaze Shifted: Looking away too long ({gaze_status})")
                        attention_score = max(30, attention_score - 2)
                else:
                    look_away_start = None
                    attention_score = min(100, attention_score + 1)
                    
                # Draw head orientation vectors overlay text
                cv2.putText(
                    frame, f"Yaw: {yaw:.1f} Pitch: {pitch:.1f}", (x_min, y_min - 10),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (241, 196, 15), 1, cv2.LINE_AA
                )
            else:
                face_visible = False
                gaze_status = "Lost"
                look_away_start = None
                
                if face_lost_start is None:
                    face_lost_start = now_time
                elif now_time - face_lost_start > 2.0:
                    warnings.append("Status Trigger: Face Lost (> 2.0s)")
                    attention_score = max(0, attention_score - 5)
            
            # 3. Posture Logic
            if pose_results.pose_landmarks:
                posture, slope, avg_z = calculate_posture(pose_results.pose_landmarks, w, h)
                if posture != "Normal":
                    warnings.append(f"Posture Warning: {posture}")
                    attention_score = max(40, attention_score - 1)
                    
                # Draw shoulders telemetry markers
                left_shoulder = pose_results.pose_landmarks.landmark[11]
                right_shoulder = pose_results.pose_landmarks.landmark[12]
                ls_pos = (int(left_shoulder.x * w), int(left_shoulder.y * h))
                rs_pos = (int(right_shoulder.x * w), int(right_shoulder.y * h))
                cv2.circle(frame, ls_pos, 5, (230, 126, 34), -1)
                cv2.circle(frame, rs_pos, 5, (230, 126, 34), -1)
                cv2.line(frame, ls_pos, rs_pos, (52, 152, 219), 2)
            else:
                posture = "Unknown"
            
            # 4. Hand Tracking and Behavior Detection
            hands_visible = False
            hand_warning = "None"
            close_to_chin = False
            touching_face_flag = False
            active_hand_point = None
            active_face_point = None
            
            if hands_results.multi_hand_landmarks:
                hands_visible = True
                for hand_lms in hands_results.multi_hand_landmarks:
                    # Draw simple hand dots
                    for lm in hand_lms.landmark:
                        cx, cy = int(lm.x * w), int(lm.y * h)
                        cv2.circle(frame, (cx, cy), 3, (155, 89, 182), -1)
                    
                    # Landmarks: Wrist (0), Index Tip (8)
                    wrist_px = (int(hand_lms.landmark[0].x * w), int(hand_lms.landmark[0].y * h))
                    index_tip_px = (int(hand_lms.landmark[8].x * w), int(hand_lms.landmark[8].y * h))
                    index_base_px = (int(hand_lms.landmark[5].x * w), int(hand_lms.landmark[5].y * h))
                    pinky_base_px = (int(hand_lms.landmark[17].x * w), int(hand_lms.landmark[17].y * h))
                    
                    if face_results.multi_face_landmarks:
                        face_landmarks = face_results.multi_face_landmarks[0]
                        nose_px = (int(face_landmarks.landmark[1].x * w), int(face_landmarks.landmark[1].y * h))
                        chin_px = (int(face_landmarks.landmark[152].x * w), int(face_landmarks.landmark[152].y * h))
                        
                        # Calculate face bounding box bounds
                        x_coords = [lm.x for lm in face_landmarks.landmark]
                        y_coords = [lm.y for lm in face_landmarks.landmark]
                        f_x_min, f_x_max = int(min(x_coords) * w), int(max(x_coords) * w)
                        f_y_min, f_y_max = int(min(y_coords) * h), int(max(y_coords) * h)
                        
                        # Logic 2: Face Touching (Index finger tip 8 or wrist 0 to central landmark / nose 1 or within bounding box)
                        d_index_nose = np.sqrt((index_tip_px[0] - nose_px[0])**2 + (index_tip_px[1] - nose_px[1])**2)
                        d_wrist_nose = np.sqrt((wrist_px[0] - nose_px[0])**2 + (wrist_px[1] - nose_px[1])**2)
                        
                        inside_bbox = False
                        for lm in hand_lms.landmark:
                            lx, ly = int(lm.x * w), int(lm.y * h)
                            if f_x_min <= lx <= f_x_max and f_y_min <= ly <= f_y_max:
                                inside_bbox = True
                                break
                        
                        if d_index_nose < 65 or d_wrist_nose < 65 or inside_bbox:
                            touching_face_flag = True
                            if not active_hand_point:
                                active_hand_point = index_tip_px if d_index_nose < d_wrist_nose else wrist_px
                                active_face_point = nose_px
                                
                        # Logic 3: Supporting Head (Palm base/lower fingers and lower jaw/chin 152)
                        d_wrist_chin = np.sqrt((wrist_px[0] - chin_px[0])**2 + (wrist_px[1] - chin_px[1])**2)
                        d_index_base_chin = np.sqrt((index_base_px[0] - chin_px[0])**2 + (index_base_px[1] - chin_px[1])**2)
                        d_pinky_base_chin = np.sqrt((pinky_base_px[0] - chin_px[0])**2 + (pinky_base_px[1] - chin_px[1])**2)
                        
                        if d_wrist_chin < 60 or d_index_base_chin < 60 or d_pinky_base_chin < 60:
                            close_to_chin = True
                            closest_d = min(d_wrist_chin, d_index_base_chin, d_pinky_base_chin)
                            if closest_d == d_wrist_chin:
                                active_hand_point = wrist_px
                            elif closest_d == d_index_base_chin:
                                active_hand_point = index_base_px
                            else:
                                active_hand_point = pinky_base_px
                            active_face_point = chin_px
            
            # Update temporal duration logic for Supporting Head (> 2 seconds)
            if close_to_chin:
                if supporting_head_start is None:
                    supporting_head_start = now_time
                elif now_time - supporting_head_start > 2.0:
                    hand_warning = "Supporting Head"
            else:
                supporting_head_start = None
                
            # If not supporting head, but touching face is active
            if hand_warning == "None" and touching_face_flag:
                hand_warning = "Touching Face"
                
            # Draw visual alert elements if active
            if hand_warning != "None":
                warnings.append(f"Hand Behavior Warning: {hand_warning}")
                attention_score = max(30, attention_score - 2)
                
                if active_hand_point and active_face_point:
                    # Draw indicator connecting line
                    cv2.line(frame, active_hand_point, active_face_point, (79, 79, 241), 3) # Coral Red
                    cv2.circle(frame, active_hand_point, 10, (79, 79, 241), 2)
                    cv2.circle(frame, active_face_point, 8, (79, 79, 241), -1)
                    
                    # Text warning marker
                    mid_x = (active_hand_point[0] + active_face_point[0]) // 2
                    mid_y = (active_hand_point[1] + active_face_point[1]) // 2
                    cv2.putText(
                        frame, hand_warning.upper(), (mid_x - 50, mid_y - 12),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.45, (79, 79, 241), 2, cv2.LINE_AA
                    )
                 
            # Build current metrics payload
            metrics_payload = {
                "face_visible": face_visible,
                "posture": posture,
                "attention_score": int(attention_score),
                "warnings": warnings,
                "gaze": gaze_status,
                "hands_visible": hands_visible,
                "hand_warning": hand_warning
            }
            
            # --- 5. RENDER ON-FRAME VISUAL HUB INFO FOR SOCKET EXPORT ---
            # Black overlay header for proctor details (increased height to accommodate hand metrics)
            cv2.rectangle(frame, (0, 0), (w, 130), (31, 31, 31), -1)
            
            # Status indicators color scheme
            face_col = (113, 204, 46) if face_visible else (79, 79, 241)
            gaze_col = (113, 204, 46) if gaze_status == "Center" else (79, 79, 241)
            posture_col = (113, 204, 46) if posture == "Normal" else (79, 79, 241)
            hand_col = (113, 204, 46) if hand_warning == "None" else (79, 79, 241)
            
            cv2.putText(frame, f"FACE: {'CONNECTED' if face_visible else 'LOST'}", (20, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.55, face_col, 2, cv2.LINE_AA)
            cv2.putText(frame, f"GAZE: {gaze_status.upper()}", (20, 60), cv2.FONT_HERSHEY_SIMPLEX, 0.55, gaze_col, 2, cv2.LINE_AA)
            cv2.putText(frame, f"POSTURE: {posture.upper()}", (20, 90), cv2.FONT_HERSHEY_SIMPLEX, 0.55, posture_col, 2, cv2.LINE_AA)
            cv2.putText(frame, f"HANDS: {hand_warning.upper() if hand_warning != 'None' else ('DETECTED' if hands_visible else 'NONE')}", (20, 120), cv2.FONT_HERSHEY_SIMPLEX, 0.55, hand_col, 2, cv2.LINE_AA)
            cv2.putText(frame, f"ATTENTION: {int(attention_score)}%", (w - 180, 45), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (52, 152, 219), 2, cv2.LINE_AA)
            
            # Compress processed frame into JPEG
            ret, buffer = cv2.imencode('.jpg', frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
            if not ret:
                continue
                
            # Encode frame to base64 string
            frame_base64 = base64.b64encode(buffer).decode('utf-8')
            
            # Embed frame in payload and send JSON over WebSockets
            metrics_payload["image"] = f"data:image/jpeg;base64,{frame_base64}"
            
            await websocket.send_json(metrics_payload)
            
            # Standard delay to stream at ~24 FPS and reduce CPU throttle
            await asyncio.sleep(0.04)
            
    except WebSocketDisconnect:
        print("[WS Disconnected] Proctor pipeline disconnected gracefully.")
    except Exception as e:
        print(f"[Error] Stream error: {e}")
    finally:
        cap.release()
        face_mesh.close()
        pose.close()
        hands.close()
        print("[Resources Released] Camera capture and model threads closed successfully.")

@app.get("/health")
def health_check():
    return {"status": "ok", "service": "online_exam_proctor_engine"}

if __name__ == "__main__":
    print("=" * 70)
    print("  FASTAPI AI PROCTORING WEB MODULE INITIALIZING  ")
    print("  Host: http://127.0.0.1:8000")
    print("  WebSocket: ws://127.0.0.1:8000/ws/stream")
    print("=" * 70)
    uvicorn.run(app, host="127.0.0.1", port=8000)
