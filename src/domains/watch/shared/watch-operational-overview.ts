export type WatchRelatedWork = {
  href?: string; id: string; title: string; status: string; assignee: string | null;
  updatedAt: string; completedAt: string | null;
};
export type WatchOperationalOverview = {
  holdingOrder?: { id: string; refNo: string } | null;
  sale: string; stock: string; consignment: string;
  serviceCompleted: number; serviceOpen: number;
  workVisible: boolean; active: WatchRelatedWork[]; completed: WatchRelatedWork[];
};
