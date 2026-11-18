export interface DriveNode {
  id: number; parentId: number | null; ownerId: number; name: string;
  type: 'file' | 'folder'; status: 'pending' | 'ready' | 'error';
  size: number; role: 'owner' | 'edit' | 'read';
}
