import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {loadMirrorNames,mirrorNames,names,upstreamHashSource} from './identity.mjs';
import {MIRROR,CATALOG,TOPIC} from './intake.mjs';
import {resemblesOfficial} from './budgets.mjs';
import {generate} from './catalog.mjs';

const here=path.dirname(new URL(import.meta.url).pathname);
const root=path.join(here,'..');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const preset=read(path.join(root,'mirror-identity.json'));
const fixture=name=>read(path.join(here,'identity-fixtures',name+'.json'));
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// Every word that names an identity or an organisation of a document.
function brandTokens(document){
 const words=[...document.originIdentities,document.destinationIdentity].flatMap(i=>[i.visibleName,i.identifierRoot,i.internalName]);
 for(const value of Object.values(document.bindings))if(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value))words.push(value.split('/')[0]);
 words.push(document.bindings.owner);
 return [...new Set(words.map(w=>w.toLowerCase()))];
}
const tokenPattern=tokens=>new RegExp(`(?<![A-Za-z0-9])(?:${tokens.map(escape).join('|')})(?![A-Za-z0-9])`,'i');

test('AGNOSTIC: no mirror script names a product or an organisation',()=>{
 const pattern=tokenPattern(brandTokens(preset)),offenders=[];
 for(const file of fs.readdirSync(here).filter(f=>f.endsWith('.mjs')&&!f.endsWith('.test.mjs')))
  fs.readFileSync(path.join(here,file),'utf8').split('\n').forEach((line,i)=>{if(pattern.test(line))offenders.push(`${file}:${i+1}: ${line.trim().slice(0,120)}`);});
 assert.deepEqual(offenders,[]);
});

test('SCOPE: no script that imports the identity redeclares its binding',()=>{
 for(const file of fs.readdirSync(here).filter(f=>f.endsWith('.mjs')&&!f.endsWith('.test.mjs'))){
  const text=fs.readFileSync(path.join(here,file),'utf8'),imported=/import \{\s*names as (\w+)/.exec(text)?.[1];
  if(!imported)continue;
  assert.ok(!new RegExp(`(?:const|let|var)\\s+${imported}\\b|\\(\\s*${imported}\\s*\\)\\s*=>|\\b${imported}\\s*=>|function\\s*\\w*\\s*\\([^)]*\\b${imported}\\s*[,)=]`).test(text),file+' redeclares '+imported);
 }
});

test('PRESET: the current identities give exactly the names the scripts used as literals',()=>{
 const n=loadMirrorNames();
 assert.equal(MIRROR,'https://github.com/border-dev/border-community-mirror.git');
 assert.equal(CATALOG,'https://github.com/border-dev/border-community-plugins.git');
 assert.equal(TOPIC,'border-plugin');
 assert.equal(n.manifest,'border-plugin.json');
 assert.equal(n.catalog,'border-catalog.json');
 assert.equal(n.marketplace,'border-marketplace.json');
 assert.equal(n.destination.internalName,'border');
 assert.equal(n.origin.internalName,'orca');
 assert.equal(n.destination.visibleName+' Community Plugins','Border Community Plugins');
 assert.equal(n.owner,'border-dev');
 assert.equal(n.temp('intake'),'border-intake-');
 assert.equal(n.temp('proof'),'border-proof-');
 assert.equal(n.appSyncDirectory,'scripts/border/upstream-sync/');
 assert.equal(n.appProductIdentity,'src/shared/border/branding/product-identity.json');
 assert.equal(n.appRepository,'border-dev/border');
 assert.equal(n.sourceCondition,'border-source');
 for(const login of ['border-dev','BorderDev','borderdeu','border_dev'])assert.equal(resemblesOfficial(login),true,login);
 for(const login of ['someone','orbit-ai-labs'])assert.equal(resemblesOfficial(login),false,login);
 const files=generate({catalog:{catalogVersion:2,name:'Border Community Plugins',owner:'border-dev',plugins:[]},active:[],identities:{},locks:{},status:{},directory:{directoryVersion:1,plugins:[]}},{version:1,generatedAt:'2026-01-01T00:00:00.000Z',plugins:[]});
 assert.deepEqual(n.catalogHeader,{name:'Border Community Plugins',owner:'border-dev'});
 const legacy=generate({catalog:{catalogVersion:2,name:'Earlier Community Plugins',owner:'earlier-owner',plugins:[]},active:[],identities:{},locks:{},status:{},directory:{directoryVersion:1,plugins:[]}},{version:1,generatedAt:'2026-01-01T00:00:00.000Z',plugins:[]});
 assert.deepEqual([legacy['border-catalog.json'].name,legacy['border-catalog.json'].owner,legacy['border-marketplace.json'].name,legacy['border-marketplace.json'].owner],['Border Community Plugins','border-dev','Border Community Plugins','border-dev']);
 assert.deepEqual(Object.keys(files),['border-catalog.json','border-marketplace.json','identities.json','releases.lock.json','status.json','directory.json']);
});

test('PRESET: the destination agrees with the vendored product identity',()=>{
 const product=read(path.join(root,'vendor',names.appProductIdentity));
 assert.equal(product.name,preset.destinationIdentity.productIdentity.name);
 assert.equal(product.stateDirectory,preset.destinationIdentity.productIdentity.stateDirectory);
});

test('PRESET: the upstream verifier source equals the earlier literal replacement, byte for byte',()=>{
 const source=fs.readFileSync(path.join(root,'vendor/src/main/plugins/artifacts/plugin-content-hash.ts'),'utf8');
 const earlier=source.replaceAll('border-plugin-tree-v1','orca-plugin-tree-v1').replaceAll("'.border'","'.orca'");
 assert.notEqual(earlier,source);
 assert.equal(upstreamHashSource(source,names),earlier);
});

for(const set of ['set-a','set-b'])test(`FICTITIOUS ${set}: coherent names, none from the current product, verifier mapped or refused`,()=>{
 const document=fixture(set),n=mirrorNames(document),d=document.destinationIdentity.identifierRoot;
 const current=tokenPattern(brandTokens(preset));
 const derived=[n.manifest,n.originManifest,n.catalog,n.marketplace,n.treeFormat,n.originTreeFormat,n.temp('intake'),n.appSyncDirectory,n.appProductIdentity,n.pluginIdPrefix,n.destination.internalName+'-plugin',n.destination.stateDirectory,n.origin.stateDirectory,n.originWord.source];
 for(const value of derived)assert.ok(!current.test(value),`${set} leaks a current name: ${value}`);
 assert.equal(n.manifest,`${d}-plugin.json`);
 assert.equal(n.destination.internalName+'-plugin',document.destinationIdentity.internalName+'-plugin');
 const source=`['${n.destination.stateDirectory}']\nhash.update('${n.treeFormat}\\0')`;
 assert.equal(upstreamHashSource(source,n),`['${n.origin.stateDirectory}']\nhash.update('${n.originTreeFormat}\\0')`);
 assert.throws(()=>upstreamHashSource(fs.readFileSync(path.join(root,'vendor/src/main/plugins/artifacts/plugin-content-hash.ts'),'utf8'),n),/does not carry/);
 for(const origin of document.originIdentities)assert.ok(n.originWord.test('made with '+origin.visibleName));
});

test('REFUSALS: malformed documents and collisions never yield names',()=>{
 for(const [name,mutate,error] of [
  ['RENAME mode',d=>{d.executionMode='RENAME';},/SYNC/],
  ['origin equals destination',d=>{d.originIdentities[0].internalName=d.destinationIdentity.internalName;},/share internalName/],
  ['no owner',d=>{delete d.bindings.owner;},/bindings.owner/],
 ]){const d=structuredClone(fixture('set-a'));mutate(d);assert.throws(()=>mirrorNames(d),error,name);}
});

test("ROLES: core SYNC roles are enforced", () => {
 for (const mutate of [d => d.destinationIdentity.role = "UPSTREAM", d => d.originIdentities[0].role = "DESTINATION", d => d.originIdentities[0].role = "HISTORICAL"]) {
 const d = JSON.parse(fs.readFileSync(new URL("../mirror-identity.json", import.meta.url), "utf8")); mutate(d); assert.throws(() => mirrorNames(d), /SYNC requires/);
 }
});
