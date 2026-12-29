# Суми: вільна їзда

Браузерна 3D-гра. Зараз готовий етап 0: перевірка рушія на тестовій вулиці (це ще не Суми).

```bash
npm install
npm run dev
```

Відкрий http://localhost:5180. Рушій вибирається сам; примусово: `?renderer=webgpu` або `?renderer=webgl`.

Керування: WASD або стрілки, пробіл = ручне гальмо, C = камера, R = на дорогу, F3 = показники.

- `npm test`: фізика машини без браузера
- `npm run build`: перевірка типів і збірка
- `node tools/measure.mjs http://localhost:5180 <тека> drive`: FPS у чистому профілі Chrome (режими `drive`, `parts`, `shots`, `keys`)
- `node tools/firefox.mjs http://localhost:5180 <файл.png>`: перевірка у Firefox
- Моделі та світло: `Blender -b --factory-startup -P tools/blender/stage0.py -- public/stage0 2048 96`
