export interface ProctorLog {
  timestamp: string;
  type: 'info' | 'warning' | 'error' | 'success';
  message: string;
}

export type ProctorStatus = 'Face Visible' | 'Face Lost';
