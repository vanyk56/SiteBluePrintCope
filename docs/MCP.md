# site-blueprint MCP 2.4.0

Сервер общается с клиентом по стандартным потокам (stdio). Весь вывод инструментов направляется в stderr. Для установки нужны Node.js 20.12+ и npm. Рекомендуется Node.js 22.13+.

1. Распакуйте весь архив, например в `C:/Tools/site-blueprint`. В папке с `package.json` выполните `npm ci`, затем `npm run setup`.
2. Внесите запись из `examples/mcp.json` в объект `mcpServers` вашей конфигурации Cursor или Claude Desktop. Укажите абсолютный путь к распакованному файлу. Сохраните настройки других серверов.
3. Перезапустите клиент и проверьте список инструментов. Для Windows можно заменить запись сервера на следующую.

```json
{
  "mcpServers": {
    "site-blueprint": {
      "command": "C:/Tools/site-blueprint/site-blueprint-mcp.exe"
    }
  }
}
```

EXE запускает тот же Node.js с аргументом `mcp`. Клиент сам запускает процесс. Для ручной проверки выполните `node bin/site-blueprint.mjs mcp` и передайте строку `{"jsonrpc":"2.0","id":1,"method":"tools/list"}` через stdin.

| Инструмент | Пример аргументов | Результат |
|---|---|---|
| discover_pages | `{"url":"https://example.com","priorityOnly":true,"maxPages":25}` | До 100 маршрутов из навигации и sitemap, без генерации проекта |
| export_design | `{"url":"https://example.com","mobile":true,"outDir":"C:/Work/output"}` | Абсолютный путь designFile к файлу design.json |
| clone_site | `{"url":"https://example.com","pages":"/docs,/pricing","maxPages":3}` | Проект и пути к его файлам |
| extract_design_tokens | `{"fromDir":"C:/Work/output/run"}` | Токены и список компонентов |
| pick_component | `{"fromDir":"C:/Work/output/run","query":"hero"}` | Код компонента |
| heal_project | `{"dir":"C:/Work/output/run","iterations":3}` | Сборка с исправлением ошибок |
| verify_clone | `{"dir":"C:/Work/output/run","url":"http://localhost:3000"}` | Сравнение работающего проекта с оригиналом |

Для `fromDir` и `dir` подставьте значение `outDir` из ответа `clone_site`. Запускайте сборку только для доверенных проектов. Для общего каталога результатов задавайте абсолютный `outDir`. Для CLI по умолчанию используется папка output в рабочем каталоге процесса, для Windows-лаунчера — output рядом с файлами программы.
