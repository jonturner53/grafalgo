/** @file becolorCommon.mjs
 * 
 *  @author Jon Turner
 *  @date 2026
 *  This is open source software licensed under the Apache 2.0 license.
 *  See http://www.apache.org/licenses/LICENSE-2.0 for details.
 */

import { assert, assertEnabled as ae } from '../../common/Assert.mjs';
import Graph from '../../dataStructures/graphs/Graph.mjs';
import Flograph from '../../dataStructures/graphs/Flograph.mjs';
import matchEG from '../../graphAlgorithms/match/matchEG.mjs';
import maxflowPPf from '../../graphAlgorithms/maxflow/maxflowPPf.mjs';
import { range, scramble } from '../../common/Random.mjs';
import { randomRegularBigraph }
		from '../../graphAlgorithms/misc/RandomGraph.mjs';
import ecolorVerify from '../../graphAlgorithms/ecolor/ecolorVerify.mjs';

// 
// The following methods are used when generating unique tints
// at each input, while taking into account the effect of
// "speedup". Speedup is modeled by introducing a minimum spacing
// between consecutive tints (called the "gap").
// A color c is a tint if for some integer, i>=0 c-1 < 1+i*gap <= c.
//

/** Determine the tint value for a specified index and gap.
 *  @param i is a positive integer
 *  @param gap is the nominal inter-tint spacing
 *  @return the i-th tint value
 */
export function itint(i, gap) {
	return 1 + Math.ceil((i-1)*gap);
}

/** Determine the number of tints upper-bounded by a given color
 *  @param c is a color
 *  @param gap is the tint spacing
 *  @return the number of tints <=c.
 */
export function tintCount(c, gap) {
	return 1 + Math.floor((c-1)/gap);
}

/** Determine the index of next tint lower-bounded by a given color
 *  @param c is a color
 *  @param gap is the tint spacing
 *  @return the index of the smallest tint value >=c
 */
export function tintIndex(c, gap) {
	return tintCount(isTint(c,gap) ? c : c+1, gap);
}

/** Determine if a color is a tint.
 *  @param c is a color
 *  @param gap is the tint spacing
 *  @return the true if c is a legitimate tint value
 */
export function isTint(c, gap) {
	return tintCount(c, gap) != tintCount(c-1, gap);
}

/** Determine the largest tint for a graph */
export function maxTint(g) {
	let max = 0;
	for (let e = g.first(); e; e = g.next(e))
		max = Math.max(max, g.tint(e));
	return max;
}

/** Determine the largest color used to color a graph. */
export function maxColor(g) {
	let cmax = 0;
	for (let e = g.first(); e; e = g.next(e)) {
		cmax = Math.max(cmax, g.color(e));
	}
	return cmax;
}

// lower bounds

/** Compute lower bound on the required number of colors
 *  using the degree bound method.
 *  @param g is a Graph with edge tints
 *  @return the lower bound
 */
export function degreeBound(g) {
	ae() && assert(g.tint);
	let lb = 0;
	for (let u = 1; u <= g.n; u++) {
		let d = g.degree(u);
		let evec = []; let i = 0;
	  	for (let e = g.firstAt(u); e; e = g.nextAt(u,e))
			evec[i++] = e;
		evec.sort((e1,e2)=>g.tint(e1)-g.tint(e2));
		i = 1;
		for (let e of evec) {
	        lb = Math.max(lb, g.tint(e) + (d-i++));
		}
    }
	return lb - maxTint(g);
}

/** Compute lower bound on the required number of colors
 *  using the matching bound method.
 *  @param g is a Graph with edge tints
 *  @return the lower bound, expressed as the number of colors
 *  larger than the largest tint.
 */
export function matchBound(g) {
	ae() && assert(g.tint);
	let fc = new Graph(g.n, g.edgeRange);
	let total = 0; let c;
	for (c = 1; total < g.m; c++) {
		// construct G_c (by adding edges to previous G_c)
		// could speed this up by first sorting edges by tint
		for (let e = g.first(); e; e = g.next(e)) {
			if (g.tint(e) == c) fc.join(g.left(e), g.right(e), e);
		}
		// find max matching in fc and add its size to total
		let [match] = matchEG(fc);
		total += match.size();
	}
	return (c-1) - maxTint(g);
}

/** Compute lower bound on the required number of colors
 *  using the input/output count method
 *  @param g is a Graph with edge tints
 *  @return the lower bound
 */
export function iocntBound(g) {
	ae() && assert(g.tint);
	let minTint = new Int32Array(g.n+1).fill(g.m);
	for (let e = g.first(); e; e = g.next(e)) {
		let [u,v] = [g.input(e),g.output(e)];
		minTint[u] = Math.min(minTint[u], g.tint(e));
		minTint[v] = Math.min(minTint[v], g.tint(e));
	}
	let icnt = new Int32Array(g.m+1); // # of  inputs with a tint<=c
	for (let u = 1; u <= g.ni; u++) icnt[minTint[u]]++;
	for (let c = 1; c <= icnt.length; c++) icnt[c] += icnt[c-1];
	let ocnt = new Int32Array(g.m+1); // # of outputs with a tint<=c
	for (let v = g.ni+1; v <= g.n; v++) ocnt[minTint[v]]++;
	for (let c = 1; c < ocnt.length ; c++) ocnt[c] += ocnt[c-1];

	let c; let ecount = 0;
	for (c = 1; ecount < g.m; c++) ecount += Math.min(icnt[c], ocnt[c]);
	return (c-1) - maxTint(g);
}

/** Compute lower bound on the number of distinct tints covered
 *  by a coloring using the split bound method.
 *  @param g is a Graph with edge tints
 *  @return the lower bound
 */
export function splitBound(g) {
	ae() && assert(g.tint);
	let d = new Int32Array(g.n+1);
	for (let u = 1; u <= g.n; u++) d[u] = g.degree(u);
	let tmax = maxTint(g);

	let fg = buildFlograph(g,tmax);

	// find good bounds for binary search
	let lo = Math.max(degreeBound(g), matchBound(g));
	let delta = 2; let hi = lo+delta;
	while(1) {
		if (check4split(g,d,tmax,fg,hi)) break;
		lo = hi+1; delta *= 2; hi = lo+delta;
	}
	// perform binary search to find smallest C for which graph
	// can be split
	while (lo < hi) {
		let mid = Math.floor((lo+hi)/2);
		if (check4split(g,d,tmax,fg,mid)) {
			hi = mid;
		} else {
			lo = mid+1;
		}
	}
	return hi - maxTint(g);
}

/** Construct flow graph for determining split lower bound (split helper).
 *  @param g is a bipartite graph with edge tints
 *  @param tmax is the largest tint in g
 *  @return a flow graph with min flow requirements; if there is a flow
 *  that satisfies the min flow requirements in which the
 *  result is returned
 */
function buildFlograph(g, tmax) {
	// create and configure flow graph
	let fg = new Flograph(g.n*tmax+4, g.edgeRange+g.n*(tmax+1)+3);
	fg.addEdgeProperty(['tint',0]);
		// note: fg.tint is min flow requirement,
		// g.tint is minimum color
	let s = fg.n-3; let t = fg.n-2;
	fg.source = fg.n-1;  fg.sink = fg.n;

	// now, build core edges, preserving edge numbers from g
	for (let e = g.first(); e; e = g.next(e)) {
		let [u,v] = [g.left(e),g.right(e)]
		if (!g.isInput(u)) [u,v] = [v,u];
		let f = g.tint(e);
		fg.join((u-1)*tmax + f, (v-1)*tmax + f, e);
		fg.cap(e, 1);
	}
	// now, build s/t, source/sink and chain edges
	fg.join(fg.source,t);
	for (let u = 1; u <= g.n; u++) {
		let u1 = (u-1)*tmax+1; // where source/sink edges attach
		if (g.isInput(u)) {  // u is an input
			for (let i = u1; i < u1+tmax-1; i++) fg.join(i, i+1);
			fg.join(fg.source, u1); fg.join(s, u1);
				// in Flograph incoming edges inserted at front of
				// endpoint lists
		} else { // u is an output
			fg.join(u1,t); fg.join(u1,fg.sink);
			for (let i = u1; i < u1+tmax-1; i++) fg.join(i+1, i);
		}
	}
	fg.join(s,fg.sink); // this edge is first into fg.sink

	// and last edge
	let e = fg.join(t,s); fg.cap(e,tmax*g.n);

	return fg;
}

/** Determine if a split is possible on a specified color (split helper).
 *  @param g is original graph
 *  @param d is array of vertex degrees in g
 *  @param tmax is largest tint
 *  @param fg is the flow graph used to determine if g can be split
 *  @param C is a color
 *  @return true if g can be split into subgraphs H and J for all h
 *  in [1,tmax] or false if not; H is a subgraph of G_h which has
 *  a degree bound of h and J is the remaining edges of G and has
 *  maximum degree <=C-h
 */
function check4split(g, d, tmax, fg, C) {
	fg.clearFlow();
	for (let h = 1; h <= tmax ; h++) {
		adjustCapacities(g, d, tmax, fg, C, h);
		maxflowPPf(fg); // flow added for each successive value of h;
					    // works since capacities increase with h

		for (let e = fg.firstOutof(fg.source); e;
				 e = fg.nextOutof(fg.source,e)) {
			if (fg.flow(e) != fg.cap(e)) {
				return false;
			}
		}
	}
	return true;
}

/** Adjust edge capacities in flow graph for new value of h (split helper).
 *  @param g is original graph
 *  @param d is array of vertex degrees in g
 *  @param tmax is largest tint
 *  @param fg is the flow graph used to determine if g can be split
 *  @param C is a color
 *  @param h is a second color
 *  @param on return the edge capacities have been adjusted so that
 *  the part of fg that is reachable from the source corresponds to G_h
 */
function adjustCapacities(g, d, tmax, fg, C, h) {
	let sourceCap = 0; // total capacity of source edges to core
	let sinkCap = 0;   // total capacity of sink edges from core
	for (let u = 1; u <= g.n; u++) {
		let u1 = (u-1)*tmax+1; // where source/sink edges attach
		if (g.isInput(u)) {
			let e = fg.firstInto(u1);   fg.cap(e,  Math.min(h,C-d[u]));
			let ee = fg.nextInto(u1,e); fg.cap(ee, Math.max(0,d[u]-(C-h)));
			sourceCap += fg.cap(ee); let ecap = h;
			for (let i = u1; ecap; i++) { // chain capacities
				fg.cap(fg.firstInto(i+1), --ecap);
			}
		} else {
			let e = fg.firstOutof(u1);   fg.cap(e,  Math.min(h,C-d[u]));
			let ee = fg.nextOutof(u1,e); fg.cap(ee, Math.max(0,d[u]-(C-h)));
			sinkCap += fg.cap(ee); let ecap = h;
			for (let i = u1; ecap; i++) {
				fg.cap(fg.firstOutof(i+1), --ecap);
			}
		}
	}
	fg.cap(fg.firstInto(fg.sink), sourceCap);
	fg.cap(fg.firstOutof(fg.source), sinkCap);
}

/** Return array of lower bounds on the number of colors required. */
export function lowerBounds(g) {
	return [degreeBound(g), matchBound(g)];
}

/** Return array of upper bounds on the largest color required for
 *  graphs with specified parameters.
 *  @param idmax is largest input degree
 *  @param odmax is largest output degree
 *  @param return the upper bound expressed as the number of colors larger
 *  than the largest tint
 */
export function upperBound(idmax, odmax) {
	return Math.max(idmax,odmax)-1;
}

/** Generate a random bipartite test case for bounded edge coloring.
 *  @param ni is the number of inputs to the graph
 *  @param id is the average degree of any input vertex
 *  @param no is the number outputs
 *  @param degree regularity [i,j] means the input degrees may differ
 *  by <i and the output degrees by <j; can abbreviate [i,i] as i.
 *  @param tcount is the number of tints to be used (must be at least
 *  equal to the largest input degree)
 *  @param gap specifies speedup factor for use in switching
 *  applications; color tints are selected to emulate packet arrival
 *  times separated by intervals larger than 1
 *  @return a random graph with tints for each edge
 *  that can be colored with cmax or fewer colors
 */
export function random(ni, id, no=ni, reg=1, tcount=0, gap=1) {
    // generate a random bipartite graph
	let g = randomRegularBigraph(ni, id, no, reg);
	g.addEdgeProperty(['tint',0]); g.addEdgeProperty(['color',0]);
	let [idmax,odmax] = g.maxDegree(); let dmax = Math.max(idmax, odmax);
	if (!tcount) tcount = idmax;
	ae() && assert(tcount >= idmax);

	// assign random tints to edges at each input
	let x = range(tcount);
	for (let u = 1; u <= ni; u++) {
		scramble(x); let i = 1;
		for (let e = g.firstAt(u); e; e = g.nextAt(u,e)) {
			g.tint(e, itint(x[i++],gap));
		}
	}
	return g;
}

/** Generate a hard test case.
 *  @param n is the number of inputs
 *  @param gap is the nominal inter-tint spacing (used to model speedup in
 *  crossbar scheduling applications)
 *  @return a graph with tints and colors
 */
export function hardcase(n, gap=1) {
	let g = new Graph(3*n-1, n*n, ['tint',0]);
	g.setBipartition(n);
	for (let u = 1; u <= n; u++) {
		for (let i = 1; i <= u; i++) {
			let e = g.join(u, n+i); g.tint(e, itint(i,gap));
		}
		for (let i = u+1; i <= n; i++) {
			let e = g.join(u, 2*n+u); g.tint(e, itint(i,gap));
		}
	}
	return g
}

/** Color a hardcase graph with a specified number of extra colors.
 *  @param g is a graph constructed using hardcase(n,gap)
 *  @param k is the number of extra colors to be used for the coloring
 *  it is assumed to be at least equal to hardbound(n,gap)
 *  @return the graph with its edges colored.
 */
export function hardcolor(g,k) {
	if (!g.color) g.addEdgeProperty(['color',0]);
	let n = g.inputCount();

	// initialize t[i] to be the i-th tint
	let t = new Array(n+1);
	for (let e = g.firstAt(n); e; e = g.nextAt(n,e)) {
		t[g.mate(n,e)-n] = g.tint(e);
	}

	// create a descending list of bonus colors
	let b = new Array(t[n]-n);
	let j = 0;
	for (let i = n; i > 1; i--) {
		for (let c = t[i]-1; c != t[i-1]; c--) b[j++] = c;
	}

	// color edges in main triangle
	for (let v = n+1; v <= 2*n; v++) {
		for (let e = g.firstAt(v); e; e = g.nextAt(v,e)) {
			let u = g.mate(v,e);
			let d = (n-u) + (v-n);  // diagonal in main triangle
			if (d > n-k) g.color(e, t[n] + d-(n-k));
			else if (d > n-2*k && u <= 2*k) g.color(e, t[d-(n-2*k)])
			else if (d <= k) g.color(e, t[(n+1)-d]);
			else if (d <= Math.ceil(n/2)) g.color(e, t[d]);
			else if (u > d-1) g.color(e, t[d]);
			else g.color(e, b[(n-k)-d]);
		}
	}

	// color the rest
	for (let v = 2*n+1; v <= 3*n-1; v++) {
		for (let e = g.firstAt(v); e; e = g.nextAt(v,e))
			g.color(e, g.tint(e));
	}
	return g;
}

/** Compute an upper bound on the number of tints that must be colered
 *  when coloring a hardcase instance.
 *  @param n is the size of the hardcase instance
 *  @param gap is the inter-tint spacing
 *  @return the index of a tint that is an upper bound on the
 *  largest color that must be used to color hardcase(n)
 */
export function hardbound(n, gap=1) {
	if (gap == 1) return Math.ceil((n-1)/3);

	let x0 = Math.floor(n/2);
	let r0 = n-(x0+1);
	let B = itint(n,gap)-n;
	let k = (2*(x0-B) <= r0) ? Math.max(0,x0-B) :
							   Math.ceil(((x0-(B-1))+r0)/3);
	while (!hardcolorable(n,k,gap)) k++;

	return k;
}

/** Determine if hardcase instance can be colored with specified # of
 *  extra colors using "standard" coloring strategy
 *  @param n specifies the size of the hardcase instance
 *  @param k specifies the number of extra colors that can be used
 *  @param gap is the tint spacing
 *  @return true if hardcase(n,gap) can be colored with the largest color
 *  being fmax+k
 */
function hardcolorable(n, k, gap=1) {
	if (3*k >= n-1) return true;
	else if (gap == 1) return false;

	let r = (n-k)-1;
	let c = (n-2*k)-1;
	let b = nextBonus(itint(n,gap),gap);
	while (r > 2*k && r >= (n+1)/2 && c > 0) {
		if (b < itint(c,gap)) {
			return false;
		}
		b = nextBonus(b,gap);
		r -= 1; c -= 2;
	}
	return true;
}

/** Determine next smaller "bonus" color.
 *  @param c is a color
 *  @param gap is the tint spacing
 *  @return next "bonus" color larger than c
 */
function nextBonus(c,gap) {
	c--
	while (isTint(c,gap)) c--
	return c;
}

/** Create string representation of a becolor graph.
 *  Shows only the adjacency lists at inputs and uses upper-case to
 *  identify outputs.
 *  @param g is a graph with tints and possibly colors
 *  @param show controls what edge properties are shown: 1 for tints,
 *  2 for colors, 3 for both.
 */
export function toString(g,show=1) {
	return g.toString(5,(e,u) => {
							let v = g.mate(u,e); let ic = g.inputCount();
							let s = g.x2c(v-ic) + ':';
							if (show == 1) s += g.tint(e);
							else if (show == 2) s += g.color(e);
							else s += `${g.tint(e)}/${g.color(e)}`;
							return s;
						}, u => g.x2c(u,1));
}

/** Verify a bounded edge coloring.
 *  @param g is a bipartite graph with weights, representing colors
 *  @return a string which is empty if the coloring is a proper
 *  edge coloring with the minimum number of colors, otherwise an error string
 */
export function verify(g) {
	let s = ecolorVerify(g);
	if (s) return s;
	for (let e = g.first(); e; e = g.next(e)) {
		if (g.color(e) < g.tint(e)) 
			return `color ${g.color(e)} of edge ${g.e2s(e)} ` +
				   `violates its tint ${g.tint(e)}`;
	}
	return '';
}
