import fs from 'node:fs'
const libs = [
  'react',
  'react-dom',
  'scheduler',
  'three',
  'leaflet',
  'lucide-react',
  '@fontsource-variable/inter',
  '@fontsource-variable/manrope',
  'polygon-clipping',
  'robust-predicates',
  'splaytree',
]
let out =
  'Plotform third-party notices\n\nPoly Haven CC0 models, HDRI and textures (https://polyhaven.com/license)\n'
for (const id of [
  'suburban_field_02',
  'street_lamp_01',
  'painted_wooden_bench',
  'shrub_01',
  'tree_small_02',
  'grass_ground',
  'excavated_soil_wall',
  'aerial_asphalt_01',
])
  out += 'https://polyhaven.com/a/' + id + '\n'
for (const pkg of libs) {
  const dir = 'node_modules/' + pkg + '/'
  const license = fs.readdirSync(dir).find((f) => /^license/i.test(f))
  const text = license
    ? fs.readFileSync(dir + license, 'utf8')
    : fs
        .readFileSync(dir + 'README.md', 'utf8')
        .split('## License')
        .at(-1)
  out += '\n\n--- ' + pkg + ' ---\n' + text
}
fs.writeFileSync('public/THIRD-PARTY.txt', out)
