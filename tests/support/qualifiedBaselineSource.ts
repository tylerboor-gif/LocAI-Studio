import {execFileSync} from 'node:child_process';
/** Frozen historical v6.8.3.3 claims are checked against the exact qualified source,
 * not silently reinterpreted as restrictions on the owner-authorized next release. */
export function qualifiedBaselineSource(path:string):string {
 return execFileSync('git',['show',`94815e9994ea1eb04b2b29730e02a56bacd049e9:${path}`],{encoding:'utf8'});
}
