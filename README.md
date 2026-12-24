# 미우 (구 Snap Lyrics)

영어 찬양·팝송 가사 사진을 읽어 한 줄씩 해설하는 웹앱.

- 화면: index.html, app.js, dict.js(기본 사전), sample.js(예시 곡 Amazing Grace)
- 사진 읽기: vendor/ Tesseract.js (브라우저 안에서 읽음)
- 듣기: 브라우저 목소리, 없으면 vendor/mespeak (GPL)
- AI 자동 해설: netlify/functions/explain.mjs → /api/explain
  - Netlify 환경 변수 OPENAI_API_KEY (또는 GEMINI_API_KEY)에 키를 넣는다. 키는 화면 코드에 넣지 않는다.
