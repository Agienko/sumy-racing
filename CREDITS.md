# Джерела й ліцензії

## Карта
- `input/map.osm`: © учасники OpenStreetMap, [ODbL 1.0](https://www.openstreetmap.org/copyright). Завантажено через Overpass API 29.12.2026.

## Рельєф
- Copernicus DEM GLO-30, файл N50 E034, завантажено 29.12.2026 з [AWS Open Data](https://registry.opendata.aws/copernicus-dem/). У грі й у `data/terrain.json` перероблені дані: лише земля, без дахів і дерев. Обов'язковий підпис:
  > produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

## Бібліотеки
- PixiJS 8.24.0 та @pixi/3d 0.2.1: MIT
- @dimforge/rapier3d-compat 0.21.0: Apache-2.0

Лише для підготовки карти й моделей, у гру не потрапляють:
- clipper-lib 6.4.2: BSL-1.0
- earcut 3.3.0: ISC
- @gltf-transform (core, extensions, functions) 4.5.1: MIT
- meshoptimizer 1.3.0: MIT

## Моделі, текстури та світло

Машини потоку, колеса, світлофори та знаки зроблено кодом цього проєкту (`tools/blender/traffic.py`, `tools/blender/city/props.py`), без чужих моделей. Так само й перехожі (`tools/blender/people.py`): постаті вигадані, реальних людей не зображають.
Створені для цього проєкту скриптами в `tools/blender`. Контури будинків і вулиць узято з OpenStreetMap (ODbL). Чужих матеріалів немає.

## Звук
Усі звуки рахує код цього проєкту (`src/audio/synth.ts`). Чужих записів немає.

## Фото-зразки з Wikimedia Commons
Лише для звіряння форм під час моделювання. У гру як текстури не потрапляють.

| Файл | Автор | Ліцензія | Джерело |
|---|---|---|---|
| altanka-01.jpg | Віктор Полянко | CC BY-SA 3.0 | [Sumy - Altanka.JPG](https://commons.wikimedia.org/wiki/File:Sumy_-_Altanka.JPG) |
| altanka-02.jpg | Віктор Полянко | CC BY-SA 3.0 | [Sumy - Altanka (p2).JPG](https://commons.wikimedia.org/wiki/File:Sumy_-_Altanka_%28p2%29.JPG) |
| altanka-03.jpg | Mykola Rykov | CC BY-SA 3.0 | [Sumy.Altanka.JPG](https://commons.wikimedia.org/wiki/File:Sumy.Altanka.JPG) |
| altanka-04.jpg | Віктор Полянко | CC BY-SA 4.0 | [Sumy - Altanka in the square.jpg](https://commons.wikimedia.org/wiki/File:Sumy_-_Altanka_in_the_square.jpg) |
| altanka-05.jpg | Haidamac | CC BY-SA 4.0 | [59-101-0104 Sumy Altanka SAM 0307.jpg](https://commons.wikimedia.org/wiki/File:59-101-0104_Sumy_Altanka_SAM_0307.jpg) |
| altanka-06.jpg | Haidamac | CC BY-SA 4.0 | [Sumy Altanka SAM 0304 59-101-0104.JPG](https://commons.wikimedia.org/wiki/File:Sumy_Altanka_SAM_0304_59-101-0104.JPG) |
| spaso-01.jpg | Dmytro Petishkin | CC BY 4.0 | [Transfiguration cathedral, Sumy 02.jpg](https://commons.wikimedia.org/wiki/File:Transfiguration_cathedral,_Sumy_02.jpg) |
| spaso-02.jpg | Dmytro Petishkin | CC BY 4.0 | [Transfiguration cathedral, Sumy 05.jpg](https://commons.wikimedia.org/wiki/File:Transfiguration_cathedral,_Sumy_05.jpg) |
| spaso-03.jpg | Dmytro Petishkin | CC BY 4.0 | [Transfiguration cathedral, Sumy 08.jpg](https://commons.wikimedia.org/wiki/File:Transfiguration_cathedral,_Sumy_08.jpg) |
| spaso-04.jpg | Dmytro Petishkin | CC BY 4.0 | [Transfiguration cathedral, Sumy 10.jpg](https://commons.wikimedia.org/wiki/File:Transfiguration_cathedral,_Sumy_10.jpg) |
| spaso-05.jpg | Максим Бондаревский | CC BY-SA 4.0 | [Sumy Transfiguration Cathedral - Aerial View - 1.jpg](https://commons.wikimedia.org/wiki/File:Sumy_Transfiguration_Cathedral_-_Aerial_View_-_1.jpg) |
| troitsky-01.jpg | Dmytro Petishkin | CC BY 4.0 | [Holy Trinity cathedral, Sumy 01.jpg](https://commons.wikimedia.org/wiki/File:Holy_Trinity_cathedral,_Sumy_01.jpg) |
| troitsky-02.jpg | Dmytro Petishkin | CC BY 4.0 | [Holy Trinity cathedral, Sumy 02.jpg](https://commons.wikimedia.org/wiki/File:Holy_Trinity_cathedral,_Sumy_02.jpg) |
| troitsky-03.jpg | Dmytro Petishkin | CC BY 4.0 | [Holy Trinity cathedral, Sumy 03.jpg](https://commons.wikimedia.org/wiki/File:Holy_Trinity_cathedral,_Sumy_03.jpg) |
| troitsky-04.jpg | Dmytro Petishkin | CC BY 4.0 | [Holy Trinity cathedral, Sumy 04.jpg](https://commons.wikimedia.org/wiki/File:Holy_Trinity_cathedral,_Sumy_04.jpg) |
| troitsky-05.jpg | Dmytro Petishkin | CC BY 4.0 | [Holy Trinity cathedral, Sumy 05.jpg](https://commons.wikimedia.org/wiki/File:Holy_Trinity_cathedral,_Sumy_05.jpg) |
| voskresenska-01.jpg | Dmytro Petishkin | CC BY 4.0 | [Church of the Resurrection, Sumy 02.jpg](https://commons.wikimedia.org/wiki/File:Church_of_the_Resurrection,_Sumy_02.jpg) |
| voskresenska-02.jpg | Dmytro Petishkin | CC BY 4.0 | [Church of the Resurrection, Sumy 03.jpg](https://commons.wikimedia.org/wiki/File:Church_of_the_Resurrection,_Sumy_03.jpg) |
| voskresenska-03.jpg | Dmytro Petishkin | CC BY 4.0 | [Church of the Resurrection, Sumy 05.jpg](https://commons.wikimedia.org/wiki/File:Church_of_the_Resurrection,_Sumy_05.jpg) |
| voskresenska-04.jpg | Dmytro Petishkin | CC BY 4.0 | [Church of the Resurrection, Sumy 07.jpg](https://commons.wikimedia.org/wiki/File:Church_of_the_Resurrection,_Sumy_07.jpg) |
| voskresenska-05.jpg | Dmytro Petishkin | CC BY 4.0 | [Bell tower of the church of the Resurrection, Sumy 01.jpg](https://commons.wikimedia.org/wiki/File:Bell_tower_of_the_church_of_the_Resurrection,_Sumy_01.jpg) |
| soborna-01.jpg | Oleh Kushch | CC BY-SA 4.0 | [Soborna Street, Sumy (2021-07-01).jpg](https://commons.wikimedia.org/wiki/File:Soborna_Street,_Sumy_%282021-07-01%29.jpg) |
| soborna-02.jpg | Віктор Полянко | CC BY-SA 3.0 | [Sumy - Soborna street.JPG](https://commons.wikimedia.org/wiki/File:Sumy_-_Soborna_street.JPG) |
| soborna-03.jpg | Indos | CC BY-SA 3.0 | [Вулиця Соборна.jpg](https://commons.wikimedia.org/wiki/File:%D0%92%D1%83%D0%BB%D0%B8%D1%86%D1%8F_%D0%A1%D0%BE%D0%B1%D0%BE%D1%80%D0%BD%D0%B0.jpg) |
| soborna-04.jpg | IhorSP | CC BY-SA 3.0 | [Соборна вулиця.JPG](https://commons.wikimedia.org/wiki/File:%D0%A1%D0%BE%D0%B1%D0%BE%D1%80%D0%BD%D0%B0_%D0%B2%D1%83%D0%BB%D0%B8%D1%86%D1%8F.JPG) |
| soborna-05.jpg | Любов Суверньова | CC BY-SA 4.0 | [Міська ратуша.jpg](https://commons.wikimedia.org/wiki/File:%D0%9C%D1%96%D1%81%D1%8C%D0%BA%D0%B0_%D1%80%D0%B0%D1%82%D1%83%D1%88%D0%B0.jpg) |
| soborna-06.jpg | Haidamac | CC BY-SA 4.0 | [59-101-0171 Sumy Soborna SAM 9510.jpg](https://commons.wikimedia.org/wiki/File:59-101-0171_Sumy_Soborna_SAM_9510.jpg) |
| soborna-07.jpg | Tanya210104 | CC BY-SA 4.0 | [Житловий будинок (мур.),вул. Соборна, 32.jpg](https://commons.wikimedia.org/wiki/File:%D0%96%D0%B8%D1%82%D0%BB%D0%BE%D0%B2%D0%B8%D0%B9_%D0%B1%D1%83%D0%B4%D0%B8%D0%BD%D0%BE%D0%BA_%28%D0%BC%D1%83%D1%80.%29,%D0%B2%D1%83%D0%BB._%D0%A1%D0%BE%D0%B1%D0%BE%D1%80%D0%BD%D0%B0,_32.jpg) |

## Фото, з якими звірялись моделі без завантаження

Переглянуто в браузері, у проєкті цих знімків немає: театр ім. Щепкіна (Wikimedia Commons), обласна наукова бібліотека (uk.wikipedia.org, debaty.sumy.ua, naurok.com.ua), краєзнавчий музей, фонтан «Садко», «Сахарок», огорожа Харківського мосту, Центральний ринок, універмаг «Київ», податкова, огорожа з сітілайтами й Макдоналдс на Покровській площі, маршрутки й тролейбус (Google Street View, 2015), ТРЦ «Мануфактура» (Google Street View і пошук зображень).
Так само звірено десять будівель центру: ОДА, садиба Харитоненка, костел Благовіщення, художній музей, Перша жіноча гімназія, Комерційний банк, Гранд-готель, Лютеранське училище (Wikimedia Commons), Свято-Покровська каплиця й корпус СумДУ з годинниковою вежею (фото відвідувачів на Google Maps).
Так само звірено заклади центру («Шалена шкварка», Old Pub, «Чехов», Lviv Croissants, Vin&Gret, «Воскресенський») і сусідні будинки: Google Street View та фото відвідувачів на Google Maps.
Так само звірено місця 11–30: садиба Сумовських, філармонія, Театр юного глядача, Олександрівська гімназія, колишній готель на Соборній 44, пам'ятники (Wikimedia Commons); конгрес-центр СумДУ, старі різниці, синагога, ЦУМ, «Космос», «Чугунка», «Партизанський рейд» (Google Maps і Street View); «Веселий сумчанин» (turpravda.org).

Так само звірено місця 31–50: пам'ятник жертвам Чорнобиля (Wikimedia Commons), решту за знімками з пошуку зображень Bing. Мурали в грі намальовано заново, це не копії.
Сайти: debaty.sumy.ua, naurok.com.ua, commons.wikimedia.org, uk.wikipedia.org, cukr.city, suspilne.media, city.sumy.ua, news.telegraf.com.ua, sumy-media.sm.ua, discover.ua, novobudovy.com, google.com/maps.
