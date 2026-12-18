'use strict';
// Run after node build.js && node nine/pack.js --release. No refs or index in the checkout are changed.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||path.join(root,'..'));
const version='v0.75.1-9show.3',base='bed59f164567388e28e7f1dc513a69215861407d';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'nine-release-')),repo=path.join(tmp,'objects.git');
const run=(bin,args,cwd=root,env=process.env)=>execFileSync(bin,args,{cwd,env,encoding:'utf8',windowsHide:true}).trim();
const git=(...args)=>run('git',args);
const ref='refs/heads/preview/9show-03',bundle='R9-SI-'+version+'.bundle';
function zip(name,files){
 run('tar',['-a','-cf',name,...files],tmp);
 const names=run('tar',['-tf',name],tmp).split(/\r?\n/);
 if(files.some(x=>!names.includes(x)))throw Error(name);
 fs.copyFileSync(path.join(tmp,name),path.join(out,name),fs.constants.COPYFILE_EXCL);
}
try{
 if(git('rev-parse','HEAD')!==base)throw Error('Requires v0.75.0 checkout');
 fs.mkdirSync(out,{recursive:true});
 git('init','--bare','-q',repo);
 const env={...process.env,GIT_DIR:repo,GIT_WORK_TREE:root,GIT_INDEX_FILE:path.join(tmp,'index'),
 GIT_ALTERNATE_OBJECT_DIRECTORIES:git('rev-parse','--path-format=absolute','--git-path','objects'),
 GIT_AUTHOR_NAME:'R9-SI Preview',GIT_AUTHOR_EMAIL:'preview@example.invalid',GIT_COMMITTER_NAME:'R9-SI Preview',GIT_COMMITTER_EMAIL:'preview@example.invalid'};
 const g=(...args)=>run('git',['-c','core.autocrlf=false',...args],root,env);
 g('read-tree',base);
 const list=(dir,re)=>fs.readdirSync(path.join(root,dir),{withFileTypes:true}).filter(x=>x.isFile()&&re.test(x.name)).map(x=>path.posix.join(dir,x.name));
 const files=['build.js','nine/START.html','nine/lab/bench/v075-reference.json','nine/pipeline/report.json','nine/lab/bench/benchmark.cjs','nine/lab/bench/report.cjs',...list('nine/handoff',/\.md$/),'nine/lab/bench/preview03.json','nine/lab/bench/preview03.md',...list('.',/^9show.*\.cmd$/i),...list('nine',/\.(?:c?js|ps1|json)$/),...list('nine/art',/\.(py|jpg|blend|json)$/),...list('nine/brain',/\.(js|json|md)$/),...list('nine/pipeline',/\.(js|vox)$/)];
 fs.copyFileSync(path.join(root,'nine/START.html'),path.join(tmp,'START.html'));
 fs.copyFileSync(path.join(root,'nine/art/Eicheninsel.jpg'),path.join(tmp,'Eicheninsel.jpg'));
 const playable=['R9-SI.html','R9-SI-Studio.html'];
 for(const f of playable){
 const file=path.join(root,'play',f);
 if(!fs.readFileSync(file,'utf8').includes('<!--nine-start-->'))throw Error('Rebuild play first');
 fs.copyFileSync(file,path.join(tmp,f));files.push('play/'+f);
 }
 g('add','-u','--','src');
 g('add','--',...files);
 const commit=g('commit-tree',g('write-tree'),'-p',base,'-m','R9-SI '+version+' | 9show preview');
 g('update-ref',ref,commit);
 const file=path.join(tmp,bundle);
 g('bundle','create',file,ref,'^'+base);
 git('bundle','verify',file);
 if(git('bundle','list-heads',file)!==commit+' '+ref)throw Error('Unexpected bundle refs');
 const verify=path.join(tmp,'verify.git');
 git('init','--bare','-q',verify);
 run('git',['-C',verify,'fetch','-q','--no-tags',file,ref+':refs/heads/check'],root,{...process.env,GIT_ALTERNATE_OBJECT_DIRECTORIES:env.GIT_ALTERNATE_OBJECT_DIRECTORIES});
 if(git('-C',verify,'rev-parse','refs/heads/check')!==commit)throw Error('Import failed');
 const cmd=[
 '@echo off','setlocal','set "url=https://github.com/n0t3-droid/R9-SI.git"',
 'set "repo=%TEMP%\\9show-%RANDOM%-%RANDOM%.git"','set "bundle=%~dp0'+bundle+'"',
 'echo Nur Vorschau auf GitHub. main und Tags bleiben unveraendert.',
 'choice /C JN /M "Vorschau hochladen?"','if errorlevel 2 exit /b 0','if not errorlevel 1 exit /b 1',
 'mkdir "%repo%" || goto fail','git init --bare "%repo%" || goto fail',
 'git -C "%repo%" fetch --no-tags "%url%" refs/heads/main:refs/heads/base || goto fail',
 'git -C "%repo%" rev-parse refs/heads/base | findstr /x "'+base+'" >nul || goto fail',
 'git -C "%repo%" bundle verify "%bundle%" || goto fail',
 'git -C "%repo%" fetch --no-tags "%bundle%" '+ref+':refs/heads/check || goto fail',
 'git -C "%repo%" rev-parse refs/heads/check | findstr /x "'+commit+'" >nul || goto fail',
 'git -C "%repo%" push --no-follow-tags "%url%" refs/heads/check:'+ref+' || goto fail',
 'echo Vorschau hochgeladen.','pause','exit /b 0',':fail','echo Abbruch. Basis, Bundle, GitHub-Zugang und Netzwerk pruefen.','pause','exit /b 1'];
 fs.writeFileSync(path.join(tmp,'VORSCHAU.cmd'),cmd.join('\r\n')+'\r\n');
 fs.writeFileSync(path.join(tmp,'LIESMICH.txt'),['R9-SI '+version,'Spiel-ZIP entpacken und START.html im Browser starten. F9 zeigt den Katalog.','Im Studio unter Baeume eine Art waehlen. Bauteil und VOX speichern das ganze Modell.','Notizen bleiben im Browserprofil. In der Arbeitsliste mit Export als JSON sichern.','Das Studio startet separat mit R9-SI-Studio.html. Live-Updates brauchen den lokalen Server aus dem Quellprojekt.','GitHub-ZIP separat entpacken. Mit Git für Windows und Schreibzugriff startet VORSCHAU.cmd den Upload nach Bestätigung.','Nur der Zweig preview/9show-03 wird veröffentlicht. Kein Release, kein Tag. Nicht den alten Sammel-Uploader verwenden.','Basis '+base,'Vorschau '+commit].join('\r\n'));
 const pdf='R9-SI_Mathematik_und_Physik.pdf';
 fs.copyFileSync(path.join(root,'docs',pdf),path.join(tmp,pdf));
 fs.copyFileSync(path.join(root,'LICENSE'),path.join(tmp,'LICENSE'));
 zip('R9-SI-'+version+'.zip',[...playable,'START.html','Eicheninsel.jpg','LIESMICH.txt','LICENSE',pdf]);
 zip('GitHub-'+version+'.zip',[bundle,'VORSCHAU.cmd','LIESMICH.txt']);
 const src='Quellcode-'+version+'.zip';
 g('archive','--format=zip','--prefix=R9-SI/','--output='+path.join(tmp,src),commit);
 fs.copyFileSync(path.join(tmp,src),path.join(out,src),fs.constants.COPYFILE_EXCL);
 console.log(commit,out);
}finally{fs.rmSync(tmp,{recursive:true,force:true})}




