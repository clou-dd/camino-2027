# camino-2027
Our Camino de Santiago Honeymoon

## 파일 구성
- `index.html`: 가이드북 본문
- `sw.js`, `manifest.webmanifest`, `assets/icons/`: 홈 화면에 추가하고 인터넷 없이 열기 (파일의 `?v=` 숫자를 바꾸면 `sw.js`의 `VERSION`과 목록도 같이 바꿔요)
- `assets/guide.css`, `assets/guide.js`: 디자인과 날짜 이동
- `assets/sheet-sync.js`, `apps-script/Code.gs`: 출발 전 준비 체크리스트와 짐 구성 체크 (Google 시트 공유, 탭 `prep`, `packing`)

## 체크리스트를 Google 시트로 공유하기 (처음 한 번)
1. Google 드라이브에서 새 스프레드시트를 만들어요. 이름은 자유예요. 예: `camino-2027 짐 체크`
2. 메뉴 **확장 프로그램 → Apps Script**를 열고, 기본 코드를 지운 뒤 `apps-script/Code.gs` 내용을 그대로 붙여 넣고 저장해요.
3. 왼쪽 톱니바퀴 **프로젝트 설정 → 스크립트 속성 → 스크립트 속성 추가**에서 속성 `PASSCODE`, 값에는 두 사람만 아는 암호를 넣어요.
4. 오른쪽 위 **배포 → 새 배포 → 유형: 웹 앱**을 골라요.
   - 실행 사용자: **나**
   - 액세스 권한이 있는 사용자: **모든 사용자**
   - 배포를 누르고 권한을 허용하면 `https://script.google.com/macros/s/…/exec` 주소가 나와요.
5. 그 주소를 `assets/sheet-sync.js` 맨 위 `var ENDPOINT = '…';`의 따옴표 안에 넣어요.
6. 가이드북에서 암호를 한 번 입력하면, 그 브라우저에서는 두 체크리스트 모두 계속 체크할 수 있어요.

시트의 `prep`, `packing` 탭에서 체크 기록(항목 키, 체크 여부, 시각)을 볼 수 있어요. 준비 체크리스트의 `c0`~`c10`은 페이지의 항목 순서와 같아요. 코드를 고친 뒤에는 **배포 관리 → 수정 → 새 버전**으로 다시 배포해야 반영돼요.

## 우리의 메모 (포스트잇)
체크리스트와 같은 공유 암호(`PASSCODE`)로 보고 붙여요. 시트의 `notes` 탭에 쌓이고, 내용은 스크립트 속성 `NOTES_KEY`로 섞어서 저장돼요. `NOTES_KEY`는 한 번 정한 뒤 바꾸지 마세요. 예전 `NOTE_CODE_GROOM`, `NOTE_CODE_BRIDE` 속성은 더 이상 쓰지 않아 지워도 돼요.
