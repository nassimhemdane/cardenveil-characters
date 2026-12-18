import {simulate} from '../src/combat/simulation.js';
import {mkdirSync,writeFileSync} from 'node:fs';
const total=Number(process.argv[2])||40,result={combats:total,victory:0,defeat:0,blocked:0,maxRounds:0,errors:[],winningSeed:null};
for(let i=0;i<total;i++){const r=simulate(`tactical-${i}`);result[r.result||'blocked']++;result.maxRounds=Math.max(result.maxRounds,r.rounds);if(r.error)result.errors.push(r.error);if(r.result==='victory'&&!result.winningSeed)result.winningSeed=r.seed;}
mkdirSync('../../.tmp/combat-validation',{recursive:true});writeFileSync('../../.tmp/combat-validation/simulations.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(result.blocked||result.errors.length)process.exitCode=1;
