---
title: OpenAPI
---

# OpenAPI 명세

API 전체를 OpenAPI 3.1 형식으로 적은 파일이 있습니다.

```bash
curl https://koreapoliticsapi.vercel.app/openapi.json
```

주소와 응답 모양, 타입별 필드가 다 들어 있어서 API 도구에 바로 넣을 수 있습니다. 타입마다 실제
레코드 하나가 예시로 붙어 있습니다.

:::note
이 파일은 저장소의 `schema/`에서 빌드할 때마다 만듭니다. 그래서 검증기가 받는 레코드 모양과 항상 같고, 모든 레코드가 이 명세에 맞는지 테스트에서 확인합니다.
:::

## 도구에 넣기

- [Swagger Editor](https://editor.swagger.io/): File › Import URL에 위 주소를 넣으면 주소별 설명과
  응답 모양을 볼 수 있습니다
- Postman: Import에서 주소를 넣으면 요청 모음이 만들어집니다
- [Redocly](https://redocly.com/docs/cli/):
  `npx @redocly/cli preview-docs https://koreapoliticsapi.vercel.app/openapi.json`

## 클라이언트 코드 만들기

OpenAPI를 읽는 코드 생성기라면 무엇이든 됩니다. TypeScript 타입만 필요하면 이렇게 합니다.

```bash
npx openapi-typescript https://koreapoliticsapi.vercel.app/openapi.json -o kpa.d.ts
```

## 알아 둘 것

- `info.version`은 `schema_version`과 같습니다. 필드 이름을 바꾸거나 없앨 때만 올라갑니다
- 자리, 임기, 공약은 id에 `/`가 들어갑니다. 생성된 클라이언트는 경로 변수의 `/`를 `%2F`로 바꿔
  보내는데, 이 API는 둘 다 같은 레코드를 돌려줍니다. 자세한 규칙은 [주소 규칙](/docs/api)에 있습니다
- 키나 인증이 없습니다. 명세의 `security`도 비어 있습니다
- 목록 응답은 타입 전체가 한 번에 옵니다. 페이지를 나누지 않습니다
