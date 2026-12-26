// Draws the two clips of examples/technical/playback.opf.json (opf#1865) and their preview pictures: a satellite over Earth, and the pixels of a
// camera sensor. Every picture is computed by the shader below, so the files carry no one else's work. Needs a browser with WebGL and WebCodecs:
//   pnpm --filter @openpresentation/opf-render build && node scripts/generate-playback-example-clips.mjs
// The encoder is the browser's, so another computer writes other bytes of the same film.
import { writeFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const render = createRequire(new URL("../packages/render/package.json", import.meta.url));
const { build } = render("esbuild"), { chromium } = render("playwright");
const assets = new URL("../examples/technical/assets/", import.meta.url);
/** `T` runs from 0 to 1 over the clip; `M` is the scene. */
const SCENES = `precision highp float; uniform vec2 R; uniform float T; uniform float M; // T: 0..1 over the clip
#define PI 3.14159265
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0,s,0,1,0,-s,0,c);} mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1,0,0,0,c,-s,0,s,c);} mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,-s,0,s,c,0,0,0,1);}
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
vec3 sun=normalize(vec3(-.55,.5,.7)); vec3 sat; mat3 sr;
vec2 satd(vec3 p){vec3 q=sr*(p-sat);float body=box(q,vec3(.055,.07,.055)),pan=box(vec3(abs(q.x)-.19,q.y,q.z),vec3(.115,.055,.004)),arm=box(q,vec3(.09,.007,.007)),lens=max(length(q.xz)-.032,abs(q.y+.085)-.025);
 vec2 r=vec2(body,1.);if(pan<r.x)r=vec2(pan,2.);if(arm<r.x)r=vec2(arm,3.);if(lens<r.x)r=vec2(lens,4.);return r;}
vec3 orbit(vec2 uv){
 vec3 ro=vec3(0,.12,3.1),rd=normalize(vec3(uv,-1.75));vec3 C=vec3(.0,-1.35,0.);float rad=1.55;
 float a=mix(-.62,.62,T);sat=C+vec3(sin(a)*2.02,cos(a)*2.02,.42);sr=ry(.45)*rz(a)*rx(.18);
 vec3 col=vec3(.012,.02,.045);float st=h(floor(rd*230.));col+=step(.9975,st)*vec3(.7,.8,1.)*h(floor(rd*230.)+3.);
 vec3 oc=ro-C;float b=dot(oc,rd),c=dot(oc,oc)-rad*rad,d=b*b-c;float te=1e5;
 float rim=length(cross(oc,rd))-rad;if(rim>0.)col+=vec3(.25,.55,1.)*exp(-rim*17.)*.75;
 vec3 aim=normalize(C-sat);float spot=0.;
 if(d>0.){te=-b-sqrt(d);vec3 p=ro+rd*te,nn=normalize(p-C);vec3 q=ry(T*.55+.9)*rx(-.5)*nn;
  float l=fbm(q*2.3+4.7);float land=smoothstep(.5,.53,l);vec3 sea=mix(vec3(.015,.09,.22),vec3(.02,.24,.38),smoothstep(.36,.5,l));
  vec3 g=mix(vec3(.10,.27,.12),vec3(.46,.39,.23),smoothstep(.53,.68,l+.12*n(q*9.)));g=mix(g,vec3(.9),smoothstep(.78,.86,abs(q.y)+.1*n(q*7.)));
  vec3 base=mix(sea,g,land);float cl=smoothstep(.52,.74,fbm(ry(T*.12)*q*3.1+11.));float df=max(dot(nn,sun),0.);
  float sp=pow(max(dot(reflect(-sun,nn),-rd),0.),40.)*(1.-land)*.5;base=mix(base,vec3(.95),cl*.85);
  col=base*(df*1.25+.035)+sp*(1.-cl);col+=vec3(.25,.5,1.)*pow(1.-max(dot(nn,-rd),0.),3.)*.75*(.25+df);
  vec3 hit=C-aim*rad;float dd=length(p-hit);spot=smoothstep(.17,.15,dd);float ed=smoothstep(.022,.0,abs(dd-.16));col+=vec3(1.,.72,.25)*(spot*.18+ed*.9);}
 // the camera's view, a faint cone from the satellite to the ground
 float glow=0.;for(int i=0;i<40;i++){float t=1.6+float(i)*.055;if(t>te)break;vec3 p=ro+rd*t;float k=dot(p-sat,aim);if(k>.1&&k<.5){float rr=length(p-sat-aim*k);glow+=smoothstep(k*.35,k*.1,rr)*.018;}}col+=vec3(1.,.72,.25)*glow;
 float t=1.2;for(int i=0;i<80;i++){vec3 p=ro+rd*t;vec2 s=satd(p);if(s.x<.0008){if(t<te){vec2 e=vec2(.0008,0);vec3 nn=normalize(vec3(satd(p+e.xyy).x-satd(p-e.xyy).x,satd(p+e.yxy).x-satd(p-e.yxy).x,satd(p+e.yyx).x-satd(p-e.yyx).x));vec3 q=sr*(p-sat);
   vec3 m=s.y<1.5?vec3(.85,.66,.3):s.y<2.5?vec3(.05,.12,.34)+.13*step(.86,max(fract((abs(q.x)-.075)*26.),fract((q.y+.055)*27.))):s.y<3.5?vec3(.6):vec3(.12);
   float df=max(dot(nn,sun),0.);col=m*(df*1.3+.14)+pow(max(dot(reflect(-sun,nn),-rd),0.),24.)*.6;}break;}t+=s.x*.8;if(t>5.)break;}
 return col;}
float light(vec2 c){float w=T*2.*PI;return .5+.5*sin(length(c-vec2(sin(w)*3.,cos(w)*2.))*1.15-w);}
vec2 cell(vec3 p){vec2 c=clamp(floor(p.xz+.5),-7.,7.);float hh=.12+light(c)*1.15;return vec2(box(vec3(p.x-c.x,p.y-hh*.5,p.z-c.y),vec3(.4,hh*.5,.4))-.03,hh);}
vec3 sensor(vec2 uv){float a=.62+.12*sin(T*2.*PI);vec3 ro=vec3(sin(a)*13.5,9.2,cos(a)*13.5),f=normalize(vec3(0,.1,0)-ro),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f),rd=normalize(f*1.62+r*uv.x+u*uv.y);
 vec3 col=mix(vec3(.012,.02,.045),vec3(.03,.06,.12),smoothstep(-.6,.6,uv.y));float t=6.;vec2 s;bool hit=false;for(int i=0;i<150;i++){vec3 p=ro+rd*t;s=cell(p);float g=p.y+.02;s.x=min(s.x*.55,g);if(s.x<.002){hit=true;break;}t+=s.x;if(t>34.)break;}
 if(hit){vec3 p=ro+rd*t;vec2 e=vec2(.002,0);vec3 q=p;float base=step(p.y,.0);vec3 nn=base>.5?vec3(0,1,0):normalize(vec3(cell(p+e.xyy).x-cell(p-e.xyy).x,cell(p+e.yxy).x-cell(p-e.yxy).x,cell(p+e.yyx).x-cell(p-e.yyx).x));
  vec2 c=clamp(floor(p.xz+.5),-7.,7.);float l=light(c);vec2 o=mod(c,2.);vec3 k=o.x+o.y<.5?vec3(.95,.28,.25):o.x+o.y>1.5?vec3(.22,.45,1.):vec3(.25,.85,.45);
  float edge=step(max(abs(p.x),abs(p.z)),8.3);vec3 m=base>.5?mix(col,vec3(.05,.09,.16)+.05*step(.93,max(fract(p.x*2.),fract(p.z*2.))),edge):k*(.22+.95*l);
  float df=max(dot(nn,normalize(vec3(-.4,.9,.35))),0.);col=base>.5?m*(.5+.6*df):m*(df*.95+.28)+pow(max(dot(reflect(-normalize(vec3(-.4,.9,.35)),nn),-rd),0.),30.)*.35;}
 return col;}
void main(){vec3 c=vec3(0);for(int j=0;j<2;j++)for(int i=0;i<2;i++){vec2 uv=(gl_FragCoord.xy+vec2(float(i),float(j))*.5-.25-.5*R)/R.y*1.;c+=M<.5?orbit(uv):sensor(uv*1.);}c*=.25;gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(.4545*1.15)),1.);}`;
const CLIPS = [{ name: "orbit", scene: 0, seconds: 6 }, { name: "sensor", scene: 1, seconds: 5 }];

const bundle = await build({ stdin: { contents: 'import { writeMp4 } from "../packages/render/src/mp4-writer.js"; window.writeMp4 = writeMp4;', resolveDir: fileURLToPath(new URL(".", import.meta.url)) }, bundle: true, write: false, format: "iife" });
const server = http.createServer((_, response) => { response.writeHead(200, { "content-type": "text/html" }); response.end("<!doctype html>"); }); // WebCodecs needs a secure page, which localhost is.
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch(process.env.OPF_TEST_BROWSER ? { executablePath: process.env.OPF_TEST_BROWSER } : {});
try {
	const page = await browser.newPage();
	await page.goto(`http://127.0.0.1:${server.address().port}/`);
	await page.addScriptTag({ content: bundle.outputFiles[0].text });
	for (const { name, scene, seconds } of CLIPS) {
		const { mp4, still } = await page.evaluate(async ({ source, scene, seconds }) => {
			const width = 768, height = 432, fps = 30, frames = seconds * fps, canvas = document.createElement("canvas");
			canvas.width = width; canvas.height = height;
			const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true }), program = gl.createProgram();
			for (const [type, text] of [[gl.VERTEX_SHADER, "attribute vec2 p; void main() { gl_Position = vec4(p, 0, 1); }"], [gl.FRAGMENT_SHADER, source]]) {
				const shader = gl.createShader(type);
				gl.shaderSource(shader, text); gl.compileShader(shader);
				if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
				gl.attachShader(program, shader);
			}
			gl.linkProgram(program); gl.useProgram(program);
			gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
			gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
			const corner = gl.getAttribLocation(program, "p"), set = (key, ...values) => gl[`uniform${values.length}f`](gl.getUniformLocation(program, key), ...values);
			gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
			set("R", width, height); set("M", scene);
			const track = { kind: "video", scale: 90000, samples: [], width, height };
			let failed;
			const encoder = new VideoEncoder({
				error: (error) => { failed = error; },
				output: (chunk, extra) => {
					const data = new Uint8Array(chunk.byteLength);
					chunk.copyTo(data);
					if (extra?.decoderConfig?.description) track.description = new Uint8Array(extra.decoderConfig.description);
					track.samples.push({ data, time: Math.round(chunk.timestamp * 0.09), duration: 90000 / fps, key: chunk.type === "key" });
				},
			});
			encoder.configure({ codec: "avc1.64001f", width, height, framerate: fps, bitrate: 220000, latencyMode: "quality", avc: { format: "avc" } });
			let still;
			for (let frame = 0; frame < frames && !failed; frame++) {
				set("T", frame / frames); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();
				const picture = new VideoFrame(canvas, { timestamp: Math.round((frame * 1e6) / fps), duration: Math.round(1e6 / fps) });
				encoder.encode(picture, { keyFrame: frame % 60 === 0 }); picture.close();
				if (frame === Math.round(frames * 0.4)) still = canvas.toDataURL("image/jpeg", 0.82);
				while (encoder.encodeQueueSize > 4) await new Promise((resolve) => setTimeout(resolve, 2));
			}
			await encoder.flush();
			if (failed) throw failed;
			const url = await new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(new Blob(window.writeMp4([track]))); });
			return { mp4: url, still };
		}, { source: SCENES, scene, seconds });
		await writeFile(new URL(`${name}.mp4`, assets), Buffer.from(mp4.split(",")[1], "base64"));
		await writeFile(new URL(`${name}.jpg`, assets), Buffer.from(still.split(",")[1], "base64"));
	}
} finally { await browser.close(); server.close(); }
