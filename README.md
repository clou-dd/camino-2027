# camino-2027
Our Camino de Santiago Honeymoon

## 파일 구성
- `index.html`: 가이드북 본문
- `assets/guide.css`, `assets/guide.js`: 디자인과 날짜 이동
- `checklist.js`, `checklist.json`, `.github/workflows/checklist-approve.yml`: 출발 전 준비 체크리스트 (GitHub 이슈 승인 방식)
- `assets/packing.js`, `apps-script/Code.gs`: 짐 구성 체크 (Google 시트 공유 방식)

## 짐 체크를 Google 시트로 공유하기 (처음 한 번)
1. Google 드라이브에서 새 스프레드시트를 만들어요. 이름은 자유예요. 예: `camino-2027 짐 체크`
2. 메뉴 **확장 프로그램 → Apps Script**를 열고, 기본 코드를 지운 뒤 `apps-script/Code.gs` 내용을 그대로 붙여 넣고 저장해요.
3. 왼쪽 톱니바퀴 **프로젝트 설정 → 스크립트 속성 → 스크립트 속성 추가**에서 속성 `PASSCODE`, 값에는 두 사람만 아는 암호를 넣어요.
4. 오른쪽 위 **배포 → 새 배포 → 유형: 웹 앱**을 골라요.
   - 실행 사용자: **나**
   - 액세스 권한이 있는 사용자: **모든 사용자**
   - 배포를 누르고 권한을 허용하면 `https://script.google.com/macros/s/…/exec` 주소가 나와요.
5. 그 주소를 `assets/packing.js` 맨 위 `var ENDPOINT = '';`의 따옴표 안에 넣어요.
6. 가이드북의 짐 구성에서 암호를 한 번 입력하면, 그 브라우저에서는 계속 체크할 수 있어요.

시트의 `packing` 탭에서 체크 기록(항목 키, 체크 여부, 시각)을 볼 수 있어요. 코드를 고친 뒤에는 **배포 관리 → 수정 → 새 버전**으로 다시 배포해야 반영돼요.
