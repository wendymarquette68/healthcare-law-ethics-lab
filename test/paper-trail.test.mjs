import test from 'node:test';
import assert from 'node:assert/strict';
import {change,view} from '../api/classroom.mjs';
for (const [poll,size] of [['family',3],['tattoo',3],['oregon',3],['paperBefore',4],['paperAfter',4]]) {
 test(poll+' enforces its server defined size',()=>{
   const state=change({},'start',{},'instructor',true);
   change(state,'join',{name:'Student'},'student',false);
   change(state,'open',{poll},'instructor',true);
   const vote=choice=>change(state,'vote',{session:state.session,poll,choice,optionCount:99},'student',false);
   assert.throws(()=>vote(size));
   if(size===3) assert.throws(()=>vote(3));
   vote(0); vote(size-1);
   change(state,'close',{},'instructor',true);
   assert.deepEqual(view(state,'student',false).tally,Array(size-1).fill(0).concat(1));
 });
}
