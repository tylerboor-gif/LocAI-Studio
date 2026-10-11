import {useCallback,useState} from 'react';
/** The setter captures the originating workspace, including async callbacks. */
export function useScopedError(scope:string):[string,(message:string)=>void] {
 const [records,setRecords]=useState<Record<string,string>>({});
 const setError=useCallback((message:string)=>setRecords(prev=>({...prev,[scope]:message})),[scope]);
 return [records[scope]??'',setError];
}
