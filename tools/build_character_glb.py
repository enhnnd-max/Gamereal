# Génère assets/models/character_base.glb à partir du GLB original (T-pose) :
# bras baissés, pièces séparées et nommées. Usage (depuis DouceVallee/) :
#   python3 tools/build_character_glb.py assets/models/source/animal_crossing_character.glb assets/models/character_base.glb
import json,struct,numpy as np,sys
SRC=sys.argv[1]
OUT=sys.argv[2]
d=open(SRC,'rb').read()
l=struct.unpack('<I',d[12:16])[0]
j=json.loads(d[20:20+l]); b=d[20+l+8:]
def acc(i):
    a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]
    n={'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']]
    dt={5126:'<f4',5123:'<u2',5125:'<u4'}[a['componentType']]
    s=bv.get('byteOffset',0)+a.get('byteOffset',0)
    return np.frombuffer(b,dt,a['count']*n,s).reshape(-1,n).copy()
M=[]
for m in j['meshes']:
    p=m['primitives'][0]
    P=acc(p['attributes']['POSITION']).astype(np.float64); N=acc(p['attributes']['NORMAL']).astype(np.float64)
    I=acc(p['indices']).reshape(-1,3).astype(np.int64) if 'indices' in p else np.arange(len(P)).reshape(-1,3)
    # Z-up -> Y-up (x,y,z)->(x,z,-y)
    P=np.stack([P[:,0],P[:,2],-P[:,1]],1); N=np.stack([N[:,0],N[:,2],-N[:,1]],1)
    M.append([P,N,I])
SCALE=0.385; ANG=np.radians(62); PIV=np.array([0.36,1.60])
def smooth(t): t=np.clip(t,0,1); return t*t*(3-2*t)
def rot(v,side,ang):  # rotate XY components about pivot, arm goes down
    c,s=np.cos(ang),np.sin(ang); out=v.copy()
    px=PIV[0]*side; 
    dx=(v[:,0]-px); dy=(v[:,1]-PIV[1])
    # side=+1: vector (1,0)->(c,-s); side=-1: (-1,0)->(-c,-s)
    out[:,0]=px+dx*c+side*dy*s*(1) 
    out[:,1]=PIV[1]-side*dx*s+dy*c
    return out
def bend_dirs(v,n,w,side):
    pass
# shirt+arms
P,N,I=M[0]
w=smooth((np.abs(P[:,0])-0.30)/0.22)*(P[:,1]>1.42)
side=np.sign(P[:,0]); side[side==0]=1
P2=P.copy();N2=N.copy()
for sd in (1,-1):
    k=(side==sd)&(w>0)
    ang=ANG*w[k]
    px=PIV[0]*sd
    dx=P[k,0]-px; dy=P[k,1]-PIV[1]
    c,s=np.cos(ang),np.sin(ang)
    P2[k,0]=px+dx*c+sd*dy*s
    P2[k,1]=PIV[1]-sd*dx*s+dy*c
    nx,ny=N[k,0],N[k,1]
    N2[k,0]=nx*c+sd*ny*s
    N2[k,1]=-sd*nx*s+ny*c
# split by original centroid
cx=np.abs(P[I,0].mean(1))
CUT=0.62
shirt_I=I[cx<CUT]; fore_I=I[cx>=CUT]
def full_rot(P,N,sd):
    p=P.copy(); n=N.copy(); px=PIV[0]*sd
    dx=p[:,0]-px; dy=p[:,1]-PIV[1]; c,s=np.cos(ANG),np.sin(ANG)
    p[:,0]=px+dx*c+sd*dy*s; p[:,1]=PIV[1]-sd*dx*s+dy*c
    n[:,0]=N[:,0]*c+sd*N[:,1]*s; n[:,1]=-sd*N[:,0]*s+N[:,1]*c
    return p,n
parts={}
def compact(P,N,I):
    u=np.unique(I); mp=-np.ones(len(P),int); mp[u]=np.arange(len(u))
    return P[u],N[u],mp[I]
parts['Shirt']=compact(P2,N2,shirt_I)
parts['Sleeves']=compact(P2,N2,fore_I)
parts['Pants']=M[1]; parts['Shoes']=M[2]
hl=full_rot(M[3][0],M[3][1],-1); hr=full_rot(M[4][0],M[4][1],1)
parts['HandL']=(hl[0],hl[1],M[3][2]); parts['HandR']=(hr[0],hr[1],M[4][2])
parts['Head']=M[5]; parts['Ears']=M[6]; parts['Nose']=M[7]
colors={'Shirt':(0.9,0.55,0.4),'Sleeves':(0.9,0.55,0.4),'Pants':(0.44,0.36,0.29),'Shoes':(0.55,0.42,0.32),
 'HandL':(1.0,0.85,0.72),'HandR':(1.0,0.85,0.72),'Head':(1.0,0.85,0.72),'Ears':(1.0,0.85,0.72),'Nose':(1.0,0.85,0.72)}
# build glb
bin_=bytearray(); bvs=[]; accs=[]; meshes=[]; mats=[]; nodes=[]
def add_view(arr,target):
    while len(bin_)%4: bin_.append(0)
    off=len(bin_); bin_.extend(arr.tobytes()); bvs.append({'buffer':0,'byteOffset':off,'byteLength':arr.nbytes,'target':target}); return len(bvs)-1
names=list(parts)
for k,nm in enumerate(names):
    P,N,I=parts[nm]; P=(P*SCALE).astype(np.float32); N=N.astype(np.float32)
    N=(N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)).astype(np.float32)
    I=I.astype(np.uint16 if len(P)<65535 else np.uint32).reshape(-1)
    a=add_view(P,34962); accs.append({'bufferView':a,'componentType':5126,'count':len(P),'type':'VEC3','min':P.min(0).tolist(),'max':P.max(0).tolist()})
    pa=len(accs)-1
    a=add_view(N,34962); accs.append({'bufferView':a,'componentType':5126,'count':len(N),'type':'VEC3'}); na=len(accs)-1
    a=add_view(I,34963); accs.append({'bufferView':a,'componentType':5123 if I.dtype==np.uint16 else 5125,'count':len(I),'type':'SCALAR'}); ia=len(accs)-1
    mats.append({'name':nm+'Mat','doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':list(colors[nm])+[1.0],'metallicFactor':0.0,'roughnessFactor':0.9}})
    meshes.append({'name':nm,'primitives':[{'attributes':{'POSITION':pa,'NORMAL':na},'indices':ia,'material':k}]})
    nodes.append({'name':nm,'mesh':k})
nodes.insert(0,{'name':'CharacterBase','children':list(range(1,len(names)+1))})
while len(bin_)%4: bin_.append(0)
gj={'asset':{'version':'2.0','generator':'DouceVallee build_glb.py','extras':{'title':'Animal Crossing Character','author':'fdgthctyc (https://sketchfab.com/fdgthctyc)','license':'CC-BY-4.0','source':'https://sketchfab.com/3d-models/animal-crossing-character-1f7ef922a93b42259261fb753e922715'}},
 'scene':0,'scenes':[{'nodes':[0]}],'nodes':nodes,'meshes':meshes,'materials':mats,'accessors':accs,'bufferViews':bvs,'buffers':[{'byteLength':len(bin_)}]}
js=json.dumps(gj,separators=(',',':')).encode()
while len(js)%4: js+=b' '
out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(bin_))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bin_),0x004E4942)+bytes(bin_)
open(OUT,'wb').write(out)
for nm in names:
    P=parts[nm][0]*SCALE; print(nm,P.min(0).round(3),P.max(0).round(3))
