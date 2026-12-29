# Суми: вільна їзда

Браузерна 3D-гра. Зараз готові етапи 0-4 і рельєф: Покровська площа біля Альтанки за даними OpenStreetMap, справжні висоти Copernicus, машина, що б'ється, потік машин і перехожі.

```bash
npm install
npm run dev
```

Відкрий http://localhost:5180. Рушій вибирається сам; примусово: `?renderer=webgpu` або `?renderer=webgl`.

Керування: WASD або стрілки, пробіл = ручне гальмо, C = камера, R = на дорогу, Esc = пауза, F3 = показники.

- `npm test`: фізика, пошкодження, рух потоку й перехожі без браузера
- Параметри: машина `src/config/vehicle.ts`, пошкодження `src/config/damage.ts`, потік `src/config/traffic.ts`, перехожі `src/config/people.ts`
- `npm run build`: перевірка типів і збірка
- `node tools/measure.mjs http://localhost:5180 <тека> drive`: FPS у чистому профілі Chrome (режими `drive`, `parts`, `draws`, `shots`, `crash`, `traffic`, `people`, `keys`)
- `node tools/firefox.mjs http://localhost:5180 <файл.png>`: перевірка у Firefox

## Перебудова міста

Готові моделі вже лежать у `public/city`. Перебудова потрібна лише після змін карти чи генераторів (близько 5 хвилин на Apple M2 Pro, потрібні Blender 5.3 і `cwebp`):

```bash
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
node tools/map/build.mjs
node tools/map/traffic.mjs
node tools/map/people.mjs
"$BLENDER" -b --factory-startup -P tools/blender/car.py -- build/city
"$BLENDER" -b --factory-startup -P tools/blender/traffic.py -- build/city
"$BLENDER" -b --factory-startup -P tools/blender/people.py -- build/city
"$BLENDER" -b --factory-startup -P tools/blender/stage1.py -- data/pokrovska.json build/city 4096 64
node tools/pack.mjs
```

Рельєф для всієї карти вже лежить у `data/terrain.json`. Щоб порахувати його заново, завантаж [файл висот Copernicus](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N50_00_E034_00_DEM/Copernicus_DSM_COG_10_N50_00_E034_00_DEM.tif) (30 МБ) як `input/elevation/N50_E034.tif` і запусти `node tools/map/terrain.mjs` перед `build.mjs`.
