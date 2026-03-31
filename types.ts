export type StudentLevel = 'beginner' | 'intermediate' | 'advanced';

export enum Role {
  USER = 'user',
  MODEL = 'model'
}

export interface Message {
  id: string;
  role: Role;
  content: string;
  isStreaming?: boolean;
  timestamp: number;
  attachments?: Attachment[];
}

export interface Attachment {
  name: string;
  mimeType: string;
  data: string; // Base64 string
}

export interface ChatState {
  messages: Message[];
  isLoading: boolean;
  error: string | null;
}

export enum AppView {
  LECTURE_HALL = 'lecture-hall',
  EXAM_CENTER = 'exam-center',
  ADMIN_HUB = 'admin-hub',
  RESOURCE = 'resource',
  VISUALIZER = 'visualizer',
  LIVE_SEMINAR = 'live-seminar'
}

export interface Resource {
  id: string;
  name: string;
  type: 'folder' | 'file';
  parentId: string | null;
  content?: string; // Base64 for files
  mimeType?: string;
  createdAt: number;
}

export interface ChatSession {
  id: string;
  title: string;
  view: AppView;
  messages: Message[];
  lastModified: number;
}