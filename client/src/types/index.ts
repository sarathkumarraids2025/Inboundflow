export type Role = 'supply_chain_manager' | 'gate_stores_staff' | 'production_supervisor' | 'plant_leader';
export interface User { id: number; name: string; email: string; role: Role; created_at?: string }
export const ROLE_LABEL: Record<Role, string> = {
  supply_chain_manager: 'Supply Chain Manager',
  gate_stores_staff: 'Gate & Stores Staff',
  production_supervisor: 'Production Supervisor',
  plant_leader: 'Plant Leader',
};
export interface Notice { id: number; category: 'event' | 'alert'; type: string; message: string; severity: 'info' | 'success' | 'warning' | 'critical'; related_po?: string; status: 'open' | 'resolved'; is_read: number; created_at: string }
