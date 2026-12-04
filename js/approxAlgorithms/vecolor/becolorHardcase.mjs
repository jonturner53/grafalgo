/** \file hardcase.mjs
 *
 *  @author Jon Turner
 *  @date 2023
 *  This is open source software licensed under the Apache 2.0 license.
 *  See http://www.apache.org/licenses/LICENSE-2.0 for details.
 */

import { assert } from '../../common/Assert.mjs';
import Graph from '../../dataStructures/graphs/Graph.mjs';
import { itint, isTint, maxTint } from './becolorCommon.mjs';

/** Generate a hard test case.
 *  @param n is the number of inputs
 *  @param gap is the nominal inter-tint spacing (used to model speedup in
 *  crossbar scheduling applications)
 *  @param fanGraph is a flag; if on, the returned graph is a FanGraph
 *  @return a graph with tints, together with an array of lower bounds
 *  on the optimal solution value and a second array of upper bounds
 */
export function hardcase(n, gap=1, fanGraph=0) {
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
	if (!fanGraph) return g;

	// copy g to a fanGraph
	fg = new FanGraph(3*n-1, n*n, ['tint',0]); fg.setBipartition(n);
	for (let e = g.first(); e; e = g.next(e)) {
		fg.join(g.left(e), g.right(e), e); fg.tint(e, g.tint(e));
	}
	return fg;
}

/** Determine next smaller "bonus" color.
 *  @param c is a color
 *  @param gap is the tint spacing
 *  @return next "bonus" color larger than c
 */
export function nextBonus(c,gap) {
	c--
	while (isTint(c,gap)) c--
	return c;
}

/** Determine if hardcase instance can be colored with specified # of
 *  "extra colors"
 *  @param n specifies the size of the hardcase instance
 *  @param k specifies the number of extra colors that can be used
 *  @param gap is the tint spacing
 *  @return true if hardcase(n) can be colored with the larest color
 *  being <=fmax+k

number rows from top down and coloumns from left to right

let t_i by the i-th tint, coloumn 1 uses t_1, column 2 uses t_2 and so forth
let D_i by the i-th diagonal starting from bottom left; note, D_i stops in row n-(i-1);
note that if (r,c) is a cell in D_i then r-(n-i)=c

k extra colors, so last k diagonals are filled with colors t_n+1,...,t_n+k
and bottom left triangle is filled with t_{n-(k-1)},...,t_n and upper left
triange filled with t_1,...,t_k.

for the portion of diagonals D_{k+1},...,D_{n-k} in rows 2k+1 up to n,
D_i uses t_i as long as this does not conflict with the tints in the
right half of the io array

D_i can use t_i in rows i,i+1,..,n, so if n-(i-1) >= i (equivalently, i <= (n+1)/2)
then D_i can be filled with t_i and no bonus colors are needed.

Also, if i <= 2k+1, we can fill D_i with t_i.

================================================


Base partial coloring for k upper colors
Edges to outputs larger than n are colored using their assigned tints.
The last k diagonals are colored using the k upper colors
the lower left triangle is colored using tints t_{n-k+1},...,t_n.
The upper left triangle is colored using tints 1,...,k.
The remaining diagonals D_i are colored using t_i whenever
this does not conflict with the tints in the right half of the io array.

example of base coloring with n=10, k=2 and three incomplete diagonals

Note that the first ceil(n/2) diagonals can always be fully colored with
their primary tint.

A diagonal is called "incomplete" if any of its edges is uncolored
in the base coloring.

Incomplete diagonals get completed using bonus colors. A bonus color
can be used to color all the remaining edges in a diagonal if it can
color the first one up from the bottom. This edge is called the diagonal's
critical edge. If the critical edge is in column c and a bonus color b>=t_c
then b can used to complete the diagonal.

Critical edge for D_{n-i} is in row n-(i+1) and col n-(2i+1).
To complete D_{n-i} we need a bonus color b>= t_c where c=n-(2i+1)

The first incomplete diagonal has its critical edge in column 1
if n is even and column 2 is n is odd. In the latter case, bonus
color 2 is not useful and we need k larger by 1.



The last row from the top that has no critical edges is r0=n-(x0+1)

The coloring one needs at least as many bonus colors as there are
incomplete diagonals.

The number of bonus colors is B = t_n - n and note that to complete
the coloring we need at least as many bonus colors as there are
incomplete diagonals.

Let x_k be the number of incomplete diagonals when there are k
upper colors (colors>t_n); note x_0=floor(n/2)

if 2k<=r0    x_k =  x0-k
if 2k>r0     x_k = (x0-k) - (2k-r0)

Use above to get x_k for a given k. This gives us a bound on B
which we can use to find a bound on gap.

	ceil((n-1)*gap) >=  B+(n-1)
         (n-1)*gap  >   (B-1)+(n-1)
			   gap  >   1 + (B-1)/(n-1)

To get the value of k for a given gap:

   if 2(x0-B) <= r0 then k >= x0-B
   if 2(x0-B) >  r0 then k >= ((x0-(B-1))+r0)/3

Note that just because we have enough bonus colors that
does not mean we can color the graph, since we may not have
a bonus color that we can use for the critical edge.
 */
function hardcaseKcolorable(n, k, gap=1) {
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

/** Compute an upper bound on the number of tints that must be colered
 *  when coloring a hardcase instance.
 *  @param n is the size of the hardcase instance
 *  @param gap is the inter-tint spacing
 *  @return the index of a tint that is an upper bound on the
 *  largest color that must be used to color hardcase(n)
 */
export function hardcaseUpperBound(n, gap) {
	if (gap == 1) return Math.ceil((n-1)/3);

	let x0 = Math.floor(n/2);
	let r0 = n-(x0+1);
	let B = itint(n,gap)-n;

	let k = (2*(x0-B) <= r0) ? Math.max(0,x0-B) :
							   Math.ceil(((x0-(B-1))+r0)/3);

	assert(k == 0 || !hardcaseKcolorable(n,k-1,gap),
			'too high '+[n,k,gap,x0,r0,B]);

	while (!hardcaseKcolorable(n,k,gap)) k++;
		// edge cases makes exact analysis tedious

	return k;
}

export function hardcaseColor(n,gap) {
	let g = hardcase(n,gap); g.addEdgeProperty(['color',0]);
	let k = hardcaseUpperBound(n,gap);

	let t = new Array(n+1);
	for (let i = 1; i <= n; i++) t[i] = itint(i,gap);

	let B = t[n]-n; let b = new Array(B);
	let i = 0;
	for (let c = t[n]-1; c > 1; c--) {
		if (!isTint(c,gap)) b[i++] = c;
	}

console.log(k,b);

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
