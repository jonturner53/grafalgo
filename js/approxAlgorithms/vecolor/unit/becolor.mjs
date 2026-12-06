/** \file becolor.mjs
 *
 *  @author Jon Turner
 *  @date 2023
 *  This is open source software licensed under the Apache 2.0 license.
 *  See http://www.apache.org/licenses/LICENSE-2.0 for details.
 */

import { assert, assertEnabled as ae, disableAssert }
		from '../../../common/Assert.mjs';
import { Tester } from '../../../common/Testing.mjs';
import * as bec from '../becolorCommon.mjs';
import becolorMdmatch from '../becolorMdmatch.mjs';
import becolorPmatch from '../becolorPmatch.mjs';
import becolorSplit from '../becolorSplit.mjs';
import becolorHardcase, { hardcaseUpperBound, hardcaseColor }
		from '../becolorHardcase.mjs';
import Graph from '../../../dataStructures/graphs/Graph.mjs';

disableAssert();

function hard(ni, gap=1) {
	if (ae() && ni*ni>1024) return;
	let g = becolorHardcase(ni,gap);
    let tmax = bec.maxTint(g);
	let [lb,ub] =  [bec.splitBound(g,gap),
					hardcaseUpperBound(ni,gap)];
	tester.addTest(`${ni<=9 ? "small" : (ni<= 32 ? "medium" : "large")} `
				   + `hardcase(${ni},${gap}) [${lb},${ub}]`, g);
}

function random(ni, id, no, reg=1, tmax=1, gap=1) {
	if (ae() && ni*id > 2000) return;
	let g = bec.random(ni, id, no, reg, tmax, gap);
	let lb = bec.degreeBound(g);
	let ub = Math.max(...g.maxDegree())-1;
	tester.addTest(`${ni<=16 ? "small" : (ni <= 32 ? "medium" : "large")} ` +
				   'random ' +
				   `(${ni},${id},${no},${reg},${tmax},${gap}) [${lb},${ub}]`,g);
}

let algomap = {
	'mdmatch' : ['mdmatch', becolorMdmatch, bec.verify],
	'pmatch' : ['pmatch', becolorPmatch, bec.verify],
	'split' : ['split', becolorSplit, bec.verify]
}

let args = (typeof window==='undefined' ? process.argv.slice(2): argv.slice(0));
let tester = new Tester(args, algomap);

let g = Graph.fromString('{a[f:1 g:3 j:4] b[g:2 h:3 i:1] c[f:2 i:3 j:4] ' +
			 			 'd[f:4 h:2 j:3] e[h:1 i:2]}', 10, 20, ['tint',0]);
g.setBipartition(5);
tester.addTest('small graph', g);

random(8,5,8,1, 5)
random(100,20,100,3, 25)

hard(7,1);
hard(16,1);
hard(32,1);
hard(32,1.21);
hard(32,1.26);
hard(32,1.334);
hard(32,1.51);
hard(64);

tester.run();
