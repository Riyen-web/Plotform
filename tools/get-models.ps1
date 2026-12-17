param([string[]]$Models=@('street_lamp_01','painted_wooden_bench','shrub_01','tree_small_02'))
$ErrorActionPreference='Stop'
foreach($a in $Models) {
 if($a -notin @('street_lamp_01','painted_wooden_bench','shrub_01','tree_small_02')) {throw 'Unsupported model'}
 $m=(Invoke-RestMethod "https://api.polyhaven.com/files/$a").gltf.'1k'.gltf
 New-Item -ItemType Directory -Force ".cache/$a/textures" | Out-Null
 Invoke-WebRequest $m.url -OutFile ".cache/$a/$a.gltf"
 foreach($file in $m.include.psobject.Properties) {
   if($file.Name -notmatch '^(textures/)?[A-Za-z0-9_.]+$'){throw 'Unexpected path'}
   $dest=".cache/$a/$($file.Name)"
   if((Test-Path -LiteralPath $dest) -and (Get-FileHash -LiteralPath $dest -Algorithm MD5).Hash -eq $file.Value.md5){continue}
   Invoke-WebRequest $file.Value.url -OutFile $dest
   if((Get-FileHash -LiteralPath $dest -Algorithm MD5).Hash -ne $file.Value.md5){throw 'Download mismatch'}
 }
}
