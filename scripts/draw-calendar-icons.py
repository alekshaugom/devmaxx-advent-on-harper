"""Individually composed Field Notes sketches, inspired by DevMaxx's daily motifs.
Run from the repository root; outputs dependency-free SVG assets.
"""
from pathlib import Path
import random, math, html
out=Path('hub/web/assets/days');out.mkdir(parents=True,exist_ok=True)
parts=[];rng=random.Random(1)
def path(d,accent=False,width=1.15,fill='none',dash=False):
 parts.append(f'<path d="{d}" fill="{fill}" stroke="{"#18785e" if accent else "#625574"}" stroke-width="{width}"'+(' stroke-dasharray="2.2 3.2"' if dash else '')+'/>')
def line(x,y,X,Y,accent=False,dash=False,width=1.05):
 dx=X-x;dy=Y-y;j=rng.uniform(-.8,.8)
 path(f'M{x} {y} Q{(x+X)/2+j:.2f} {(y+Y)/2-j:.2f} {X} {Y}',accent,width,dash=dash)
def box(x,y,w,h,accent=False,hatch=False):
 path(f'M{x-.4} {y+.5} Q{x+w/2} {y-.8} {x+w+.3} {y} L{x+w-.2} {y+h+.5} Q{x+w/2} {y+h-.6} {x+.2} {y+h} Z',accent)
 if hatch:
  for i in range(4,int(w),5):line(x+i,y+h-2,min(x+i+5,x+w-2),y+2,True,width=.45)
def oval(x,y,rx,ry=None,accent=False,fill='none'):
 ry=ry or rx
 path(f'M{x-rx} {y} C{x-rx-1} {y-ry*.7} {x-rx*.4} {y-ry-.7} {x} {y-ry} C{x+rx*.7} {y-ry+.3} {x+rx+.5} {y-ry*.5} {x+rx} {y} C{x+rx-.2} {y+ry*.7} {x+rx*.4} {y+ry+.7} {x} {y+ry} C{x-rx*.7} {y+ry-.2} {x-rx-.7} {y+ry*.4} {x-rx} {y}',accent,fill=fill)
def dot(x,y,r=2):oval(x,y,r,accent=True,fill='#d5eee2')
def arrow(x,y,X,Y,reverse=False,dash=False):
 line(x,y,X,Y,True,dash);a=math.atan2(Y-y,X-x)
 for s in [-.6,.6]:line(X,Y,X-5*math.cos(a+s),Y-5*math.sin(a+s),True)
def text(x,y,t,size=7):parts.append(f'<text x="{x}" y="{y}" fill="#18785e" stroke="none" font-family="monospace" font-size="{size}" transform="rotate(-3 {x} {y})">{html.escape(t)}</text>')
def doc(x,y,w=30,h=48):
 path(f'M{x} {y+.5} L{x+w-8} {y-.3} L{x+w} {y+8} L{x+w-.4} {y+h} L{x+.4} {y+h+.5} Z');path(f'M{x+w-8} {y} L{x+w-8} {y+8} L{x+w} {y+8}')
def globe(x,y):oval(x,y,16);oval(x,y,6,16);line(x-15,y,x+15,y)
def folder(x,y):path(f'M{x} {y} L{x+11} {y-.3} L{x+17} {y+5} L{x+29} {y+5} L{x+28.7} {y+30} L{x-.3} {y+30} Z')
def clock(x,y,r):
 oval(x,y,r)
 for a in range(0,360,30):
  a=math.radians(a);line(x+(r-3)*math.cos(a),y+(r-3)*math.sin(a),x+(r-1)*math.cos(a),y+(r-1)*math.sin(a),width=.7)
def draw(n):
 global parts,rng
 parts=[];rng=random.Random(n*137)
 if n==1: # Long address -> base 62 -> short address.
  box(5,27,32,24);line(10,35,30,35);line(10,42,26,42);arrow(39,39,47,39);oval(58,39,10,accent=True);text(51,42,'62',9);arrow(70,39,77,39);box(79,31,16,17)
 elif n==2: # Token bucket, arriving tokens, overflow rejection.
  path('M31 19 Q32 43 36 65 L65 64 Q68 44 70 20');line(29,19,72,20);line(50,5,50,16,True,True)
  for x,y in [(42,57),(51,57),(60,57),(46,48)]:dot(x,y,3)
  arrow(69,54,92,54);line(10,29,21,40);line(10,40,21,29)
 elif n==3: # Three cache shelves.
  box(9,20,82,41)
  for x in [15,41,67]:
   box(x,26,18,29,True);line(x+2,36,x+16,36);line(x+2,46,x+16,46)
 elif n==4: # Folded paste document and storage cylinder.
  doc(10,12,32,55)
  for y,w in [(29,20),(38,21),(47,14)]:line(17,y,17+w,y)
  arrow(44,40,59,40,dash=True);oval(77,27,16,4);path('M61 27 L61 56 Q76 65 93 56 L93 27');path('M61 52 Q76 60 93 52',True)
 elif n==5: # Traffic spike and three-way load distribution.
  box(5,32,13,17);arrow(19,40,31,40);path('M32 40 L43 29 L54 40 L43 51 Z',True)
  for y in [9,33,57]:box(69,y,24,15);line(53,40,68,y+8,True)
  path('M5 22 L12 19 L18 22 L23 6 L28 21',True)
 elif n==6: # One author fans out into three feeds.
  oval(16,39,9,accent=True);line(26,39,41,39);line(41,16,41,64)
  for y in [8,32,56]:
   line(41,y+8,53,y+8);box(54,y,39,17);line(59,y+6,87,y+6);line(59,y+12,78,y+12)
 elif n==7: # Two phones and opposing message directions.
  box(7,10,23,59);box(71,11,23,58)
  for x,y in [(11,23),(75,36),(11,49)]:box(x,y,14,8,True)
  arrow(34,31,66,31);arrow(66,48,34,48,dash=True);line(15,63,23,63);line(78,63,86,63)
 elif n==8: # Queued notifications and a ringing bell.
  for x in [5,20,35]:box(x,34,11,12,True)
  arrow(48,40,59,40);path('M65 50 Q65 27 78 26 Q91 28 90 50 L94 55 L62 55 Z');path('M74 60 Q79 66 83 60',True);dot(91,20,3);line(63,25,59,20);line(92,29,96,25)
 elif n==9: # Audience queue arriving at a perforated ticket.
  for y in [32,45]:
   for x in [8,17,26]:dot(x,y,2.5)
  arrow(34,39,49,39);path('M56 20 L93 21 L93 33 Q81 39 93 46 L93 59 L55 58 L55 46 Q67 39 55 33 Z',True);line(69,23,69,56,dash=True)
  for y in [32,39,46]:line(75,y,86,y)
 elif n==10: # Search field and three autocomplete results.
  box(9,12,82,16);oval(18,19,3);line(20,22,24,25);text(31,23,'sea',9);line(50,16,50,24,True);box(10,34,80,35);line(15,40,60,40,True);line(15,51,51,51);line(15,62,65,62);line(12,45,88,45,width=.5)
 elif n==11: # Time / node / sequence ID strip.
  box(6,27,88,23);line(52,28,52,50);line(73,28,73,50)
  for x in range(12,48,6):line(x,39,x,47,True)
  text(17,63,'time');text(55,63,'node');text(77,63,'seq');line(10,32,45,32,True)
 elif n==12: # Player and adaptive bitrate stair steps.
  box(5,14,54,40);path('M27 25 L40 34 L27 44 Z',True);line(30,55,30,61);line(21,62,42,62);path('M65 65 L65 53 L75 53 L75 40 L85 40 L85 26 L95 26',True);dot(75,40)
 elif n==13: # Geospatial grid, pin and nearby drivers.
  for x in [13,37,62,87]:line(x,10,x,70,width=.6)
  for y in [10,30,50,70]:line(13,y,87,y,width=.6)
  path('M49 47 C34 31 45 22 51 28 C61 30 57 39 49 47 Z',True,fill='#e4f3ec');dot(49,33,2)
  for x,y in [(26,58),(73,21),(68,44)]:dot(x,y,2.5)
 elif n==14: # Crawler frontier branching twice.
  box(6,31,16,17,True)
  for y in [9,34,59]:
   line(23,40,44,y+6);box(44,y,14,13)
   for z in [y-4,y+10]:line(59,y+6,78,z+4,dash=True,width=.7);box(78,z,12,9)
 elif n==15: # Payment card and approval check.
  box(7,20,55,39);box(15,28,12,10,True);line(15,49,49,49);oval(79,40,13,accent=True);path('M71 40 L77 46 L87 34',True,1.7)
 elif n==16: # Partitioned event streams into a metrics graph.
  for y in [13,30,47]:
   box(5,y,39,10)
   for x in [14,23,32]:line(x,y+1,x,y+9,width=.7)
  arrow(46,35,58,35);box(60,13,34,44);path('M64 48 L70 39 L76 43 L84 26 L91 31',True);line(13,67,88,67,dash=True)
 elif n==17: # Consistent hash ring with five nodes.
  oval(50,40,26,accent=True)
  for a in [0,72,144,216,288]:
   a=math.radians(a);oval(round(50+26*math.cos(a),2),round(40+26*math.sin(a),2),5,fill='#fff')
  dot(50,40,3);line(51,44,57,59,True,dash=True)
 elif n==18: # Shared document and two independent edit cursors.
  box(20,8,60,64)
  for y in [20,30,40,50,60]:line(28,y,70 if y%20==0 else 62,y)
  line(46,25,46,35,True,width=1.8);box(43,19,14,5,True,True);line(61,45,61,55,True,width=1.8);box(61,56,14,5,True)
 elif n==19: # Ranked podium and first-place star.
  box(15,40,22,28);box(39,24,22,44,True);box(63,48,22,20);text(23,58,'2',11);text(47,43,'1',11);text(71,62,'3',11);path('M50 7 L53 13 L59 14 L54 18 L55 24 L50 21 L44 24 L46 18 L41 14 L47 13 Z',True)
 elif n==20: # Failover between two regions.
  globe(23,41);globe(77,41);path('M39 31 Q50 19 61 31',True);path('M56 26 L61 31 L55 33',True);line(9,61,36,61,dash=True);line(65,61,90,61,True)
 elif n==21: # Clock plus staggered scheduled jobs.
  clock(22,40,15);line(22,40,22,30,True);line(22,40,30,44,True)
  for y,x,w in [(20,48,19),(39,59,19),(58,72,16)]:line(43,y,95,y,dash=True,width=.6);box(x,y-5,w,10,True)
 elif n==22: # Folder delta chunks and two-way sync.
  folder(5,27);folder(65,27)
  for x in [40,48,56]:box(x,39,4,5,True,True)
  path('M39 29 Q49 15 61 29',True);path('M56 25 L61 29 L57 33',True);path('M61 54 Q49 67 39 54',True,dash=True)
 elif n==23: # Checkout cart, saga stages, compensation loop.
  path('M5 22 L13 22 L20 47 L40 47 L45 30 L17 30');oval(24,55,3);oval(38,55,3)
  for x in [58,74,90]:oval(x,38,6,accent=True)
  line(64,38,68,38);line(80,38,84,38);path('M87 53 Q73 72 55 52',True,dash=True);path('M55 58 L55 52 L61 54',True)
 elif n==24: # Parcel and dotted tracking journey to a pin.
  path('M8 21 L22 12 L37 21 L37 37 L22 45 L8 36 Z');path('M8 21 L22 29 L37 21 M22 29 L22 45',True);path('M41 34 C56 36 51 63 68 62 S85 52 90 41',True,dash=True);dot(55,48);dot(68,62);path('M90 41 C76 22 102 20 90 41 Z',True)
 elif n==25: # Outage dip and caution triangle.
  line(5,67,95,67,width=.6);path('M6 30 L20 28 L33 33 L43 30 L50 61 L60 62 L68 34 L82 30 L95 32',True,1.5);path('M55 12 L66 31 L44 31 Z');line(55,18,55,24,True);dot(55,28,1)
 elif n==26: # Booking grid with confirmed and pending reservations.
  box(8,12,84,56);line(8,25,92,25)
  for x in [20,32,44,56,68,80]:line(x,25,x,68,width=.55)
  line(8,46,92,46,width=.55);box(34,31,31,10,True,True);path('M58 52 L79 52 L79 63 L58 63 Z',True,dash=True)
 elif n==27: # Live player with adjacent streaming chat.
  box(6,14,53,41);dot(14,22,2.5);path('M28 28 L41 35 L28 43 Z',True);box(66,14,28,53)
  for y,w in [(22,20),(30,14),(38,20),(46,14),(55,20)]:line(70,y,70+w,y,True,width=.8)
  line(12,63,54,63)
 elif n==28: # Prompt tokens through model chip to generated text.
  for y in [22,32,42]:box(5,y,17,6)
  arrow(24,35,35,35);box(38,18,34,35);box(47,27,16,17,True,True)
  for x in [42,49,56,63]:line(x,12,x,18);line(x,54,x,60)
  arrow(74,35,81,35)
  for y,w in [(28,12),(35,10),(42,7)]:line(83,y,83+w,y)
 elif n==29: # Bid/ask ladders meeting at the matching point.
  for i in range(4):box(26-8*i,10+8*i,20+8*i,5,True);box(54,45+8*i,20+8*i,5)
  line(50,5,50,76,True,dash=True);dot(50,41,3)
 elif n==30: # Architecture document examined through a magnifier.
  doc(10,9,49,62);box(16,19,12,9);line(29,23,36,23);box(37,19,13,9);line(16,39,48,39);line(16,48,44,48);oval(69,47,13,accent=True);line(78,57,92,70,True,width=2.2);line(63,41,75,53);line(63,53,75,41)
 elif n==31: # Midnight clock and firework burst.
  clock(35,44,22);line(35,44,35,27,True,width=1.8);line(35,44,32,31,True)
  for a in range(0,360,45):
   a=math.radians(a);line(round(78+5*math.cos(a),2),round(22+5*math.sin(a),2),round(78+14*math.cos(a),2),round(22+14*math.sin(a),2),True)
  dot(87,57,2);dot(70,65,1.5)
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80" fill="none" stroke-linecap="round" stroke-linejoin="round">\n'+ '\n'.join(parts)+'\n</svg>\n'
for n in range(1,32):(out/f'day-{n:02}.svg').write_text(draw(n))
print('Drew 31 individual calendar SVGs.')
