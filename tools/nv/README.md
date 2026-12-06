# НВ-часть: сборка и перенос в esq-config

Конфигураторы низковольтных ПЧ (`nv_pch.html`) и УПП (`nv_upp.html`) есть на двух сайтах:
**esq-configurator** и **esq-config**. НВ-часть правится **только в esq-configurator**, а в esq-config
переносится скриптом.

## Порядок работы

```sh
python3 tools/nv/build.py                    # что установлено, чего не хватает (ничего не собирает)
python3 tools/nv/build.py all                # пересобрать всё: assets 3d view photos + тесты НВ
python3 tools/nv/build.py view photos --only ESQ-GS9_5.5-55kW gs9   # только эти корпус и фото
python3 tests/run_tests.py                   # полный прогон сайта (НВ-тесты входят)
git commit …                                 # коммит в esq-configurator

python3 tools/nv/sync_config.py ../esq-config          # перенести НВ-часть в esq-config
cd ../esq-config && python3 tests/run_tests.py && git commit …
python3 tools/nv/sync_config.py ../esq-config --check  # сверка: код 1, если esq-config отстал или правлен вручную
```

## Шаги сборки (`tools/nv/build.py`)

| шаг | что делает | результат |
|---|---|---|
| `assets` | вырезки из каталога и руководств (`assets/docs_nv`), затем сжатие PDF | `assets/nv/cat.pdf`, `fig/`, `sch/`, `dim.pdf`, `dim/`, `pwr.pdf` |
| `3d` | STEP корпусов с облака ESQ → по ZIP на корпус | `assets/nv/3d/*.zip` |
| `view` | STEP → лёгкий GLB для окна 3D (окраска корпуса и внутренностей, пульты, клеммник GS7, логотипы и таблички по поверхности детали — снимаются вместе с ней) и JSON: габариты, круглые отверстия с диаметрами (`holes3d.js`) | `assets/nv/3d/view/` |
| `photos` | фото 1600–2000 px с elcomspb.ru и облака ESQ, фон убран, новый логотип в перспективе корпуса | `assets/nv/photo/` |
| `three` | библиотека окна 3D (только при смене версии three.js) | `assets/vendor/three3d.min.js` |
| `test` | автотесты НВ | `tests/nv_tests.py` |
| `sync` | перенос в esq-config (`--config папка`) | — |

Пакеты Node (`occt-import-js`, `gltfpack`, `earcut`, `opentype.js`, `three`, `esbuild`) ставятся сами в рабочую папку
`~/.cache/esq-nv` (`--work`), там же кэш STEP. Программы и модули Python показывает проверка без аргументов:
poppler-utils, 7z, curl, Node.js 18+; `pip install pypdf pikepdf pymupdf pillow numpy opencv-python-headless rembg onnxruntime
playwright pdfplumber python-docx openpyxl`. Шаги `3d`, `view` и `photos` скачивают исходники, им нужен интернет.

Шаги воспроизводимы: `view`, `photos` и `three` дают файлы, побайтно совпадающие с теми, что в репозитории.
У `assets` PDF отличаются только служебным идентификатором, картинки отличаются на уровне шума сглаживания.
После любой сборки достаточно посмотреть `git status`.

## Что переносится в esq-config (`tools/nv/sync_config.py`)

- побайтно: `nv_data.js`, `nv_common.js`, `nv.css`, `tkp_nv.js`, `spec_xlsx.js`, `tests/nv_tests.py`,
  `assets/vendor/three3d.min.js`, `tools/optimize_pdf.py` и папки `assets/nv`, `assets/docs_nv`, `tools/nv`
  (лишние файлы в этих папках в esq-config удаляются);
- `nv_pch.html`, `nv_upp.html` с отличиями esq-config: картинки оформления PNG/JPG вместо WebP,
  кнопка «Реестр выданных ТКП» и `registry.js`.

Не переносятся: `tests/run_tests.py` (у каждого сайта свой, НВ-проверки вызываются из общего `tests/nv_tests.py`)
и остальной сайт. Если нужно новое отличие страниц esq-config, его добавляют в `to_config()` в `sync_config.py`.
