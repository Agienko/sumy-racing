# Суми: вільна їзда

Браузерна 3D-гра. Готові всі етапи 0-6: центр міста й набережна Псла за даними OpenStreetMap, справжні висоти Copernicus, машина, що б'ється, потік машин і перехожі, звук, меню, мінікарта й налаштування якості. Місто довантажується блоками під час їзди.

```bash
npm install
npm run dev
```

Відкрий http://localhost:5180. Рушій вибирається сам; примусово: `?renderer=webgpu` або `?renderer=webgl`.

Керування: WASD або стрілки, пробіл = ручне гальмо, C = камера, R = на дорогу, M = карта, Esc = пауза й налаштування, F3 = показники.

На телефоні кнопки з'являються самі: ліворуч кермо, праворуч газ, гальмо й ручник, угорі повернення на дорогу, камера й пауза. Щоб відкрити гру з телефона в тій самій мережі Wi-Fi, візьми адресу `Network`, яку друкує `npm run dev`.

- `npm test`: фізика, пошкодження, рух потоку, перехожі, меню й автоматична якість без браузера
- Параметри: машина `src/config/vehicle.ts`, пошкодження `src/config/damage.ts`, потік `src/config/traffic.ts`, перехожі `src/config/people.ts`, довантаження міста `src/config/stream.ts`, звук `src/config/sound.ts`, якість `src/config/quality.ts`
- `npm run build`: перевірка типів і збірка
- `node tools/measure.mjs http://localhost:5180 <тека> drive`: FPS у чистому профілі Chrome (режими `drive`, `stream`, `smooth`, `tour`, `parts`, `draws`, `shots`, `crash`, `traffic`, `buses`, `people`, `under`, `keys`, `menu`, `map`, `quality`, `weak`, `hitch`, `sound`). Вікно Chrome видно лише в замірах плавності (`drive`, `stream`, `smooth`, `parts`, `quality`, `weak`, `hitch`); `--window` показує його завжди
- `node tools/firefox.mjs http://localhost:5180 <файл.png>`: перевірка у Firefox

## Перебудова міста

Готові моделі вже лежать у `public/city`. Перебудова потрібна лише після змін карти чи генераторів. Потрібні Blender 5.3 і `cwebp`. Запікання світла на Apple M2 Pro триває близько пів години й весь цей час навантажує відеокарту, тому блоки рахуються по одному з паузами; краще не запускати поруч гру.

```bash
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
node tools/map/build.mjs center
node tools/map/traffic.mjs center
node tools/map/people.mjs center
node tools/map/parking.mjs center
node tools/map/minimap.mjs center
node tools/map/flow.mjs center
"$BLENDER" -b --factory-startup -P tools/blender/car.py -- build/city
"$BLENDER" -b --factory-startup -P tools/blender/traffic.py -- build/city
"$BLENDER" -b --factory-startup -P tools/blender/people.py -- build/city
node tools/bake.mjs 64
node tools/map/reach.mjs
node tools/pack.mjs
```

Якщо запікання перервалося, `node tools/bake.mjs 64 rest` дорахує лише блоки, яких бракує.

Рельєф для всієї карти вже лежить у `data/terrain.json`. Щоб порахувати його заново, завантаж [файл висот Copernicus](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N50_00_E034_00_DEM/Copernicus_DSM_COG_10_N50_00_E034_00_DEM.tif) (30 МБ) як `input/elevation/N50_E034.tif` і запусти `node tools/map/terrain.mjs` перед `build.mjs`.
