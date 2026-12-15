$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item -ItemType Directory -Force runtime | Out-Null
$file='runtime/python-3.15.2-wasi_sdk-33.zip'
if(!(Test-Path $file)){Invoke-WebRequest 'https://github.com/brettcannon/cpython-wasi-build/releases/download/v3.15.2/python-3.15.2-wasi_sdk-33.zip' -OutFile $file}
if((Get-FileHash $file).Hash -ne 'b8a63559c56760bbdc310dedb74fd69d10bcbafae26b705bea0ad353ad256888'){throw 'CPython WASI archive hash mismatch'}
tar -xf $file -C runtime
if($LASTEXITCODE){throw 'Extraction failed'}
py -3 -c "import pathlib, zipfile;d=pathlib.Path('runtime/lib/python3.15');z=zipfile.ZipFile('runtime/python315.zip','w');[z.write(p,p.relative_to(d)) for p in d.rglob('*.py')];z.close()"
if($LASTEXITCODE){throw 'Python zip failed'}
Invoke-WebRequest "https://raw.githubusercontent.com/nodejs/node/$(node -v)/LICENSE" -OutFile runtime/NODE-LICENSE
