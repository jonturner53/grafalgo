/** @file fcolorCommon.mjs
 * 
 *  @author Jon Turner
 *  @date 2026
 *  This is open source software licensed under the Apache 2.0 license.
 *  See http://www.apache.org/licenses/LICENSE-2.0 for details.
 */

import { assert, assertEnabled as ae } from '../../common/Assert.mjs';
import * as bec from './becolorCommon.mjs';
import { range, scramble, randomInteger } from '../../common/Random.mjs';
import { randomFraction } from '../../common/Random.mjs';
import { randomBigraph, randomRegularBigraph }
		from '../../graphAlgorithms/misc/RandomGraph.mjs';

// lower bounds

/** Compute lower bound on the required number of colors
 *  using the degree bound method.
 *  @param g is a FanGraph with edge tints
 *  @return the lower bound
 */
export function degreeBound(g) {
	ae() && assert(g.tint);
	let lb = 0;
	for (let v = g.ni+1; v <= g.n; v++) {
		let d = g.degree(v);
		let evec = []; let i = 0;
	  	for (let e = g.firstAt(v); e; e = g.nextAt(v,e))
			evec[i++] = e;
		evec.sort((e1,e2)=>g.tint(g.fan(e1))-g.tint(g.fan(e2)));
		i = 1;
		for (let e of evec) {
	        lb = Math.max(lb, g.tint(g.fan(e)) + (d-i++));
		}
	}
	return lb;
}

/** Compute lower bound on the required number of colors
 *  using the input/output count method
 *  @param g is a with edge tints
 *  @return the lower bound
 */
export function iocntBound(g) {
	ae() && assert(g.tint);
	let minTint = new Int32Array(g.n+1).fill(g.m);
	// when coloring fans, bound uses only output counts
	for (let e = g.first(); e; e = g.next(e)) {
		let v = g.output(e);
		minTint[v] = Math.min(minTint[v], g.tint(g.fan(e)));
	}
	// minTint[v] is now smallest tint for an edge at v
	let ocnt = new Int32Array(g.m+1); // # of outputs with a tint<=c
	for (let v = g.ni+1; v <= g.n; v++) ocnt[minTint[v]]++;
	for (let c = 1; c < ocnt.length ; c++) ocnt[c] += ocnt[c-1];
	// ocnt[c] is now # of outputs in G_c with at least one edge
	let c; let ecount = 0;
	for (c = 1; ecount < g.m; c++) ecount += ocnt[c];
	return Math.max(c-1, maxTint(g));
}

// Upper bounds

/** Upper bound based on layer method with arbitrary assignment of
 *  fans to layers.
 */
export function layerBound(g) {
	let f = new Int32Array(g.ni+1);
	for (let u = 1; u <= g.ni; u++) f[u] = g.firstFanAt(u);
	let ocnt = new Int32Array(g.n+1); let totalWidth = 0;
	let done = 0;
	while (!done) {
		// count the number of times each output is used by fans in f
		ocnt.fill(0); let width = 0;
		for (let u = 1; u <= g.ni; u++) {
			if (!f[u]) continue;
			for (let e = g.firstEdgeIn(f[u]); e; e = g.nextEdgeIn(f[u],e)) {
				let v = g.output(e);
				width = Math.max(width, ++ocnt[v]);
			}
		}
		totalWidth += width;
		done = 1;
		for (let u = 1; u <= g.ni; u++) {
			if (f[u]) f[u] = g.nextFanAt(u,f[u]);
			if (f[u]) done = 0; 
		}
	}
	return totalWidth;
}

/** Compute randomized upper bound on colors.
 *  @param fcmax is max input fan count
 *  @param odmax is max output degree
 *  @param no is number of outputs
 *  @return randomized upper bound
 */
export function randomPaletteBound(fcmax, odmax, no) {
	let k = Math.ceil(2*Math.sqrt((Math.log(2*odmax*no) /
								   Math.log(Math.log(2*odmax*no)))));
	return k * Math.max(fcmax, odmax);
}

export function kkpBound(fcmax, odmax, no) {
	return (fcmax-1) * Math.floor(Math.log2(2*no)) + 2*odmax;
}

/** Compute worst-case upper bounds on colors.
 *  @param fcmax is max fan count
 *  @param odmax is max output degree
 *  @param no is number of outputs
 *  @return vector [rand,kkp,ym] of upper bounds, where rand is the randomized
 *  upper bound, kkp is Kirkpatrick, Klawe and Pippenger bound, ym is the
 *  Yang and Masson bound
 */
export function ymBound(fcmax, odmax, no) {
	let k = 2;
	let b0 = (fcmax-1)*k + (odmax-1)*(no**(1/k)) + 1;
	let b1 = (fcmax-1)*(k+1) + (odmax-1)*(no**(1/(k+1))) + 1;
	while (b0 > b1) {
		k++;
		b0 = b1;
		b1 = (fcmax-1)*(k+1) + (odmax-1)*(no**(1/(k+1))) + 1;
	}
	return Math.ceil(b0);
}

/** Return array of lower bounds on the number of colors required. */
export function lowerBounds(g) {
	return g.tint ? [degreeBound(g), iocntBound(g)] :
					[Math.max(g.maxFanCount(), g.maxDegree()[1])];
}

/** Return array of upper bounds on the largest color required for
 *  graphs with specified parameters.
 *  @param no is number of outputs
 *  @param idmax is largest input degree
 *  @param odmax is largest output degree
 *  @param tmax is largest tint in graph
 *  @param fan is a flag; if set, idmax is interpreted as the maximum
 *  number of fans per input and upper bounds for fan coloring are returned
 */
export function upperBounds(no, idmax, odmax, tmax=1, fan=0) {
	return [(tmax-1) + ymBound(idmax,odmax,no),
			(tmax-1) + kkpBound(idmax,odmax,no)];
}

/** Generate a random test for the fan graph coloring problem.
 *  @param ni is the number of input vertices in the graph
 *  @param fc is the average fan count at each input
 *  @param no is the number of outputs
 *  @param od is the average degree of the outputs
 *  @param reg is a triple [ir,or,fr] that determines how regular
 *  the graph is; [ir,or] controls the regularity of the input and output
 *  degrees, fr controls the regularity of the fan count
 *  @param tmax is the largest tint, or 0 if no tints
 *  @param cmax is an upper limit on the number of colors needed to
 *  color the graph; must be at least as big as fc and od
 *  @param gap is a number >= 1 used in the crossbar scheduling application
 *  to model crossbars that can process packets at a faster rate than they
 *  arrive; this is done by increasing the assigned bounds in proportion
 *  to the gap
 */
export default function randomFcolor(ni, fc, no=ni, od=fc, reg=[1,1,1], tmax=0,
								     cmax=0, gap=1) {
	let id = no*od/ni;
	ae() && assert(od <= ni && id <= no && fc <= id && gap >= 1);

	if (Number.isFinite(reg)) reg = [reg,reg,reg];
	let g0 = randomRegularBigraph(ni, id, no, [reg[0],reg[1]]);
	let [idmax,odmax] = g0.maxDegree();
	g0.addEdgeProperty(['color',0]);

	// assign random colors to all edges in g0
	// these will be used to assign edges to fans
	let colorSet = range(cmax);
	for (let v = ni+1; v <= g0.n; v++) {
		scramble(colorSet); let i = 1;
		for (let e = g0.firstAt(v); e; e = g0.nextAt(v,e)) {
			g0.color(e,colorSet[i++]);
		}
	}

	// generate fan counts at inputs
	ae() && assert(fc <= id)
	let fanCount = new Int32Array(ni+1); let delta = reg[2]-.00001;
	let nf = 0; let fcmax = 0;
	for (let u = 1; u <= ni; u++) {
		fanCount[u] = randomInteger(Math.ceil(fc-delta), Math.floor(fc+delta));
		fanCount[u] = Math.min(fanCount[u], g0.degree(u));
		fcmax = Math.max(fanCount[u], fcmax);
		nf += fanCount[u];
	}
	if (!cmax) cmax = Math.max(tmax,fcmax,odmax);
	ae() && assert(cmax >= Math.max(tmax,fcmax,odmax));
	// construct FanGraph with same edges as g0
	let	g = new FanGraph(ni, no, nf, g0.edgeRange, 4*cmax, tmax>0);
	for (let e = g0.first(); e; e = g0.next(e)) {
		g.join(g0.left(e), g0.right(e), e);
	}

	let ucolors;
	let owner = new Int32Array(cmax+1);
		// owner[c] is fan that owns c at current input, or 0

	if (tmax == 0) {
		ucolors = new List(cmax);
	} else {
		ae() && assert(tmax >= bec.itint(fcmax,gap) && cmax >= Math.max(tmax));
		// assign random tints to fans at each input
		let tx = range(bec.tintCount(tmax,gap)-1); // vector of tint indexes
		let firstFan = 1;
		for (let u = 1; u <= ni; u++) {
			scramble(tx); owner.fill(0);
			g.tint(firstFan, 1); // make sure tint 1 is assigned to some fan
			let i = 1;
			for (let f = firstFan+1; f < firstFan+fanCount[u]; f++) {
				g.tint(f, bec.itint(1+tx[i++],gap));
			}
			firstFan += fanCount[u];
		}
	}

	// assign edges to fans at each input
	let firstFan = 1;
	for (let u = 1; u <= ni; u++) {
		if (tmax == 0) { // fans have no tints
			// assign each color at u to some fan at u
			ucolors.clear();
			for (let e = g.firstAt(u); e; e = g.nextAt(u,e)) {
				let c = g0.color(e);
				if (!ucolors.contains(c)) ucolors.enq(c);
			}
			let i = 0;
			for (let c = ucolors.first(); c; c = ucolors.next(c)) {
				owner[c] = firstFan+i;
				i = (i+1 < fanCount[u] ?  i+1 : 0);
			}
		} else {
			// assign colors to fans, using tints to guide assignment
			// first step, create vector of fans, sorted by tint
			let fanVec = new Int32Array(fanCount[u]);
			owner.fill(0); owner[1] = firstFan;
			fanVec[0] = firstFan; let i = 1;
			for (let f = firstFan+1; f < firstFan+fanCount[u]; f++) {
				owner[g.tint(f)] = f; fanVec[i++] = f;
			}
			fanVec.sort((f1,f2)=>g.tint(f1)-g.tint(f2));
	
			// now assign each color to some a fan with a compatible tint
			let k = fanCount[u]-1;
			for (let c = cmax; c > 0; c--) {
				if (owner[c]) continue;
				// let k be largest integer with tint(fanVec[k]) <= c
				while (g.tint(fanVec[k]) > c) k--;
				// assign c to one of the fans close to fanVec[k]
				let j = randomInteger(Math.max(0,k-4), k);
				owner[c] = fanVec[j];
			}
		}

		// finally, use colors to add edges to fans
		for (let e = g.firstAt(u); e; e = g.nextAt(u,e)) {
			g.add(e, owner[g0.color(e)]);
		}

		firstFan += fanCount[u];
	}

	return g;
}
