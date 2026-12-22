import {createFileRoute} from '@tanstack/react-router';
import {authenticateCronRequest} from '@/integrations/supabase/cron-auth';
export const Route=createFileRoute('/api/public/system-check')({server:{handlers:{POST:async({request})=>{
 const failure=await authenticateCronRequest(request);if(failure)return failure;
 const {performSystemCheck}=await import('@/lib/system-check.server');
 try{await performSystemCheck();return Response.json({ok:true});}catch{return Response.json({ok:false},{status:503});}
}}}});
