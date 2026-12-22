import { z } from 'zod';
export const PERMISSIONS = ['dashboard','finance','users','referrals','team','support','reports','security','settings','banners','payments'] as const;
export type Permission = typeof PERMISSIONS[number];
export const accessSchema = z.object({ role: z.enum(['owner','admin','support','analyst']).nullable(), permissions: z.array(z.enum(PERMISSIONS)) });
export type AdminAccess = z.infer<typeof accessSchema>;
export function canAccess(access: AdminAccess, permission: Permission) { return access.role === 'owner' || access.permissions.includes(permission); }
export const adminActionSchema = z.discriminatedUnion('action',[
 z.object({action:z.literal('settings'),payload:z.object({site_name:z.string().trim().min(2).max(40),tagline:z.string().max(100)})}),
 z.object({action:z.literal('banner'),payload:z.object({slot:z.enum(['play','deposit','withdraw','invite']),storage_path:z.string().max(300).nullable(),width:z.number().int().min(1).max(10000),height:z.number().int().min(1).max(10000),alt_text:z.string().max(160),enabled:z.boolean()})}),
 z.object({action:z.literal('team'),payload:z.object({user_id:z.string().uuid(),role:z.enum(['admin','support','analyst','remove']),permissions:z.array(z.enum(PERMISSIONS))})}),
 z.object({action:z.literal('block'),payload:z.object({user_id:z.string().uuid(),blocked:z.boolean(),reason:z.string().trim().min(5).max(300)})}),
 z.object({action:z.literal('reply'),payload:z.object({id:z.string().uuid(),reply:z.string().trim().min(1).max(4000),status:z.enum(['answered','closed'])})}),
]);
export type AdminAction = z.infer<typeof adminActionSchema>;
export function actionPermission(action: AdminAction['action']): Permission { return ({settings:'settings',banner:'banners',team:'team',block:'security',reply:'support'} as const)[action]; }
export type ReportRow = Record<string, string | number | boolean | null | string[]>;
export type AdminReport = { rows?: ReportRow[]; blocks?: ReportRow[]; audit?: ReportRow[]; daily?: {date:string;deposits:number;withdrawals:number;sessions:number}[]; transactions?:ReportRow[]; users?:number;new_users?:number;deposits?:number;withdrawals?:number;sessions?:number;rounds?:number;referrals?:number;depositors?:number;total?:number;total_transactions?:number;site_name?:string;tagline?:string;connected?:boolean; };
