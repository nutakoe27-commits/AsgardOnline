def crate(x,z,y=.04,sz=.08):
 box(x,y,z,sz,sz,sz,pine)
 if close:
  for i in [-1,1]:
   box(x+i*sz*.39,y,z,.01,sz+.006,sz+.005,gold)
   beam((x+i*sz*.38,y+sz*.51,z-.037),(x-i*sz*.38,y+sz*.51,z+.037),.009,oak)
def frame(x,z,w,d,h):
 for i in [-1,1]:
  for j in [-1,1]:
   box(x+i*w/2,h/2,z+j*d/2,.031,h,.031,oak)
   if close:box(x+i*w/2,.027,z+j*d/2,.049,.054,.05,shadow)
def crane(x,z,y=0):
 beam((x,y,z),(x,y+.33,z),.044,oak)
 beam((x+.045,y+.28,z),(x-.201,y+.36,z),.036,maple)
 if not far:
  beam((x,y+.128,z),(x-.121,y+.306,z),.021,pine)
  box(x-.18,y+.276,z,.008,.15,.008,dark)
  crate(x-.18,z,y+.16)
  cyl(x,y+.141,z,.041,.099,pine,8,(0,0,1))
def fence(z,w,h=.09,x=0):
 box(x,h*.64,z,w,.024,.023,pine)
 if not far:
  for i in range(6):box(x+w*(i-2.5)/5,h*.5,z,.021,h,.023,oak)
  box(x,h*.18,z,w,.02,.02,maple)
def badge(x,y,z,r,col):
 cyl(x,y,z,r,.016,col,9,(0,0,1))
 if close:cyl(x,y,z+.014,r*.31,.013,gold,6,(0,0,1))
def boat(x,z,y):
 for a in [-1,1]:
  box(x,y,z+a*.045,.289,.062,.018,maple)
  for b in [-1,1]:beam((x+b*.14,y,z+a*.045),(x+b*.211,y+.043,z),.021,maple)
 box(x,y-.022,z,.28,.017,.084,oak)
 if close:
  for n in range(-3,4):box(x+n*.04,y,z,.015,.011,.081,gold)
def other(k):
 if k=='well':
  cyl(0,.056,0,.183,.112,rock,9)
  cyl(0,.114,0,.128,.006,iron,9)
  if close:
   for n in range(12):
    a=n*pi/6;box(.154*cos(a),.131,.154*sin(a),.061,.032,.078,rock if n%2 else shadow,-a,(0,1,0))
  for i in [-1,1]:box(.151*i,.174,0,.036,.34,.036,oak)
  cyl(.02,.286,0,.031,.453,pine,6,(1,0,0))
  if not far:
   cyl(0,.286,0,.038,.12,straw,8,(1,0,0))
   box(.24,.24,0,.022,.114,.022,maple)
   box(0,.2,.039,.009,.18,.009,dark)
 elif k=='palisade':
  for side in [-1,1]:
   if far:box(side*.21,.112,0,.20,.234,.057,oak)
   else:
    for n in range(5):
     x=side*(.103+.048*n)
     box(x,.105,0,.044,.22,.047,pine if n%2 else oak)
     cyl(x,.241,0,.03,.054,gold,4,end=.002)
    box(side*.211,.086,.023,.24,.029,.019,dark)
   box(side*.084,.14,0,.052,.28,.077,maple)
  roof(0,.253,0,.273,.097,.174,red)
  if close:badge(0,.263,.102,.039,blue)
 elif k=='pasture':
  fence(.217,.464);fence(-.18,.463)
  for i in [-1,1]:box(i*.232,.06,.02,.025,.031,.405,oak)
  if not far:frame(0,-.095,.37,.151,.168)
  else:box(0,.08,-.12,.356,.16,.09,oak)
  roof(0,.16,-.095,.207,.078,.422,straw,False,True)
  for x in [-.117,.101]:
   box(x,.066,.091,.105,.061,.057,linen)
   if not far:
    box(x+.044,.088,.113,.034,.037,.044,oak)
    for i in [-1,1]:box(x+i*.035,.025,.09,.015,.055,.024,dark)
 elif k in ('logging','sawmill','stable','market'):
  saw=k=='sawmill';stall=k=='market';stable=k=='stable'
  h=.248 if saw else .187
  frame(0,-.056,.422,.274,h)
  if stall:
   for i in range(-2,3):
    roof(i*.091,h,-.03,.384,.085,.091,red if i%2==0 else linen,False,True)
   box(0,.068,.135,.405,.043,.109,pine)
   if not far:
    for i in range(7):box((i-3)*.054,.111,.121,.048,.045,.055,[straw,teal,rust][i%3])
    for i in [-1,1]:crate(i*.22,.226)
  elif stable:
   roof(0,h,-.056,.325,.107,.517,straw,False,True)
   for i in range(-1,2):
    box(i*.159,.048,.106,.134,.101,.02,pine)
    if not far:
     box(i*.159,.129,.079,.049,.066,.085,dark if i else linen)
     for j in [-1,1]:box(i*.159+j*.015,.163,.051,.009,.018,.019,oak)
   if not far:fence(.221,.281,.07)
  elif saw:
   for i in [-1,1]:
    box(i*.126,.306,-.047,.251,.028,.397,blue,-i*.47)
    if not far:
     box(i*.035,.357,-.049,.022,.032,.401,straw)
     box(i*.103,.183,.041,.029,.359,.041,oak)
     box(i*.083,.057,.054,.036,.052,.474,pine)
   cyl(0,.11,.061,.039,.436,maple,6,(0,0,1))
   if not far:
    for z in [-.103,.177]:cyl(0,.057,z,.024,.231,iron,8,(1,0,0))
    for j in range(4):box(.205,.018+.025*j,.043,.106,.021,.392,gold if j%2 else pine)
    pivot('Blade',0,.239,.048)
    box(0,.239,.048,.012,.128,.075,silver)
    if close:
     for j in range(6):box(0,.186+j*.017,.088,.011,.014,.013,rock,.62,(1,0,0))
  else:
   roof(0,h,-.079,.285,.097,.489,maple,False,True)
   for x,y in [(-.061,.055),(.056,.055),(0,.149)]:
    cyl(x,y,.018,.054,.412,oak,5 if far else 9,(0,0,1))
    if not far:cyl(x,y,.225,.045,.006,gold,8,(0,0,1))
   if close:
    cyl(.205,.056,.199,.057,.111,pine)
    beam((.16,.121,.19),(.269,.198,.197),.016,maple)
    box(.18,.131,.197,.019,.055,.041,slate,-.81)
 elif k=='quarry':
  for i in range(4):box(-.087,.029*(i+1),.191-.113*i,.29,.058*(i+1),.113,rock if i%2 else silver)
  crane(.207,.04)
  if close:
   for i in range(4):box(-.187,.06*(i+1),.191-.113*i,.064,.016,.093,shadow)
 elif k=='mine':
  for i in [-1,1]:
   cyl(i*.146,.109,-.049,.135,.225,shadow,5,end=.065)
   box(i*.085,.11,.12,.037,.221,.042,pine)
  box(0,.113,-.026,.182,.226,.251,void)
  roof(0,.22,.048,.354,.116,.287,rust)
  crate(-.081,.213,.046,.09)
  if not far:
   for i in [-1,1]:
    badge(-.081+i*.041,.042,.26,.024,dark)
    cyl(i*.211,.106,.084,.062,.162,slate,5,end=.033)
 elif k in ['storehouse','workshop','smithy','tradePost','treasury','barracks','hirdHall']:
  roofcolor={'storehouse':blue,'workshop':straw,'smithy':rust,'tradePost':straw,'treasury':red,'barracks':rust,'hirdHall':blue}[k]
  house(0,-.065,.434 if k!='workshop' else .34,.231,.161,.139,roofcolor,.021,rock if k in ['treasury','smithy'] else pine,along=k!='treasury')
  if k=='treasury':
   box(0,.104,.063,.144,.17,.029,straw);stairs(.099,3,.206,.057)
   if not far:box(0,.105,.083,.01,.174,.012,oak)
  if k=='storehouse':
   box(0,.099,.069,.172,.151,.031,dark)
   for i in [-1,1]:crate(.157*i,.164,.05,.101)
   if close:crate(.194,.179,.139)
  if k=='tradePost':
   crate(-.093,.199,.079,.127)
   box(.203,.135,.178,.017,.255,.022,oak)
   box(.203,.224,.178,.131,.035,.027,maple)
   if not far:
    for i in [-1,1]:badge(-.093+i*.065,.065,.268,.038,dark)
  if k=='workshop':
   box(0,.202,.109,.336,.022,.162,straw,.2,(1,0,0))
   box(0,.081,.171,.264,.029,.089,oak)
   if not far:
    frame(0,.128,.281,.108,.19)
    badge(.208,.082,.16,.081,maple)
    badge(.208,.082,.172,.049,dark)
  if k=='smithy':
   box(.124,.214,-.01,.099,.431,.098,shadow)
   box(.124,.416,-.01,.116,.044,.117,rock)
   box(-.056,.066,.151,.152,.105,.133,void)
   if not far:
    box(.124,.446,-.01,.074,.018,.072,void)
    pivot('Embers',-.055,.116,.151)
    cyl(-.055,.134,.151,.059,.056,fire,7,end=.028)
  if k=='hirdHall':
   for i in [-2,-1,1,2]:badge(i*.086,.117,.101,.044,red if i%2 else gold) if not far else box(i*.086,.117,.101,.055,.06,.017,red)
  if k=='barracks':
   for x in [-.133,.126]:
    box(x,.076,.188,.019,.152,.022,oak)
    box(x,.113,.188,.103,.019,.024,oak)
    if not far:badge(x,.083,.206,.036,red)
 elif k=='royalMint':
  for y,r,h,co,rt in [(.104,.232,.207,rock,.233),(.248,.29,.111,blue,.122),(.331,.124,.073,plaster,.117),(.391,.157,.083,blue,.034)]:
   cyl(0,y,0,r,h,co,6 if far else 8,end=rt)
  if not far:
   box(0,.153,.246,.21,.027,.059,oak)
   box(0,.091,.257,.044,.122,.043,maple)
   for i in [-1,1]:box(.089*i,.08,.246,.022,.166,.046,pine)
   cyl(0,.043,.268,.05,.022,straw)
 elif k=='camp':
  roof(0,.007,0,.424,.299,.423,red,False)
  roof(0,.008,.218,.2,.161,.025,void,False)
  for i in [-1,1]:beam((.217*i,.008,.231),(0,.299,.231),.022,linen)
 elif k in ['fort','watchtower']:
  fort=k=='fort';h=.234 if fort else .431
  if fort:
   box(0,.152,-.041,.243,.31,.218,plaster)
   if far:cyl(0,.066,0,.31,.127,oak,8)
   else:
    for j in range(1,21):
     a=j*2*pi/21;x,z=.31*sin(a),.31*cos(a)
     box(x,.08,z,.079,.158,.043,pine if j%2 else oak,a,(0,1,0))
     if close:cyl(x,.167,z,.047,.069,maple,4,end=.002)
  else:
   for i in [-1,1]:
    for j in [-1,1]:
     beam((i*.164,0,j*.158),(i*.082,h,j*.079),.039,oak)
     if not far:beam((i*.159,.044,j*.146),(-i*.104,h-.041,j*.093),.019,maple)
   if close:
    for j in range(9):box(0,.042+j*.044,.236-.014*j,.105,.015,.022,gold)
    for i in [-1,1]:beam((i*.047,0,.243),(i*.047,h,.103),.017,oak)
  box(0,h+.011,0,.266,.063,.251,pine)
  if not far:frame(0,0,.2,.19,h+.115)
  cyl(0,h+.143,0,.234,.103,red if fort else blue,4,end=.043)
 elif k in ['fieldShrine','shrine','greatTemple']:
  if k=='fieldShrine':
   cyl(0,.16,0,.128,.322,rock,6,end=.078)
   for i in [-1,1]:
    box(i*.213,.091,.039,.056,.192,.057,maple)
    beam((i*.044,.184,.123),(-i*.048,.261,.084),.018,red)
   if not far:
    cyl(0,.037,.235,.068,.077,gold)
    cyl(0,.078,.235,.051,.011,void)
  else:
   temple=k=='greatTemple'
   house(0,-.037,.421 if temple else .286,.297,.16,.21,blue if temple else red,.024,wall=oak)
   roof(0,.225,-.035,.352 if temple else .253,.177,.301,blue if temple else red)
   if temple:
    house(0,-.036,.226,.203,.144,.175,blue,.267,oak,door=False)
    if not far:
     for i in [-1,1]:
      box(i*.166,.072,.22,.057,.133,.048,pine)
      cyl(i*.166,.17,.221,.038,.093,iron,5,end=.02)
      beam((i*.166,.201,.217),(i*.141,.209,.253),.023,void)
   stairs(.143,4,.144,.078)
 elif k in ['fishery','harbor','shipyard']:
  if k=='shipyard':
   crane(.196,-.14)
   box(0,.023,.079,.49,.061,.105,oak)
   for i in range(-3,4):
    x=i*.066
    for j in [-1,1]:
     if not far or i%2==0:beam((x,.056,.087),(x,.187+abs(i)*.016,.087+j*.113),.018,maple)
   if not far:
    for j in [-1,1]:
     beam((j*.2,.061,.087),(j*.261,.289,.087),.031,maple)
     beam((-.205,.194,.087+j*.111),(.205,.194,.087+j*.111),.016,gold)
  else:
   box(0,.043,-.089,.521,.057,.227,pine)
   if not far:
    for j in range(8):box((j-3.5)*.062,.073,-.089,.059,.009,.223,maple)
   if k=='fishery':
    house(-.094,-.114,.222,.166,.12,.136,red,.077)
    box(.139,.128,-.042,.126,.101,.012,linen)
    if not far:
     for i in range(5):box(.079+.029*i,.131,-.031,.007,.114,.014,oak)
     for i in range(3):box(.139,.084+i*.044,-.032,.133,.009,.016,oak)
   else:
    crane(.111,-.051,.078)
    for i in [-1,1]:crate(i*.173,-.149,.126)
   if not far:boat(0,.172,.054)
   else:box(0,.043,.142,.34,.069,.101,oak)
 else:raise ValueError(k)

