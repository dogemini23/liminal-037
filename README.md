# LIMINAL : 037 — 꿈결의 복도

**Three.js 1인칭 3D 백룸 × 드림코어 탐험 공포 웹게임** (외부 CDN·외부 에셋 0, 100% 로컬)

> 눈을 뜨니 낯선 노란 복도, 잔잔한 수영장 홀, 그리고 파스텔빛 들판이 이어져 있었다.  
> 흩어진 **기억의 조각(VHS 테이프)** 을 모아, 이 꿈에서 깨어나야 한다.

## 3개의 리미널 구역

| Zone | 이름 | 내용 |
|---|---|---|
| 0 | **LEVEL 0 · 노란 복도 (The Lobby)** | Kane Pixels 감성의 바랜 머스터드/올리브 벽지 미로, 젖은 카펫(마른 곳·축축한 곳 roughness 차이), 3D 베젤이 달린 매립형 형광등(깜빡임·빛 풀), 혼자 켜진 옛날 CRT TV, 엉뚱한 문, 비상구 표지. 기억의 조각 4개 → 비상구 문 |
| 1 | **LEVEL 37 · 수영장 홀 (Poolrooms)** | 실제 세라믹 정사각 타일(줄눈·베벨·bump/roughness) 아치·기둥 회랑, 채광창 4개와 대각선 빛줄기, 실시간 절차 카스틱(바닥·벽·기둥 하단에 투사), 수면 접촉 젖은 띠(waterline)와 잔물결 반투명 물 셰이더(프레넬·스페큘러·글린트), 떠다니는 광택 튜브(수면 그림자), 사다리, 빛나는 하얀 문. 기억의 조각 4개 → 문 |
| 2 | **DREAM FINALE · 파스텔 들판 (The White Door)** | 인디고→라벤더→피치 노을 하늘과 부드러운 구름, 안개 속 대리석 리미널 아치 게이트 거리와 외로운 창문 구조물, 양면 시계, InstancedMesh 바람에 흔들리는 잔디·들꽃 1,000여 그루, 거대한 눈동자, 시네마틱 글로우의 하얀 문. 기억의 조각 4개 → 문을 열면 **깨어남(엔딩)** |

### 관찰자(The Observer) & 안정도(Sanity)
- 플레이어가 **등을 돌릴 때만** 아치/복도 끝에 나타났다 사라지는 검은 실루엣. 정면으로 쳐다보면 그 자리에 머문다. 사각 패널 없이 **방사형 페더 + 노이즈로 가장자리가 지글거리는 셰이더 실루엣**이며, 응시하면 실루엣 자체가 수평으로 찢어지며 색수차가 번진다.
- 관찰자를 오래 응시하거나(2.2초 이후 가속) 8m 안으로 들어가면 **안정도 저하 + 저역 드론·심장 박동·테이프 노이즈 + VHS 글리치/화면 떨림**.
- 시선을 돌리거나 멀어지면 서서히 회복. 안정도가 0이 되면 **"다시 꿈속으로…"** 리셋(현재 구역 시작점으로, 모은 조각은 유지).

## 조작

### PC
| 키 | 기능 |
|---|---|
| `W A S D` / 방향키 | 이동 |
| 마우스 (화면 클릭 → 포인터락, 또는 드래그) | 시점 회전 |
| `Shift` | 달리기 |
| `F` | 캠코더 라이트(손전등) ON/OFF |
| `E` | 상호작용 (기억의 조각 줍기 / 문 열기) |
| `M` | 음소거 |
| `Esc` | 포인터락 해제 |

### 모바일 (390×844 검증)
- 좌측 하단 **가상 조이스틱** 이동 · 화면 우측 **드래그** 시점 회전 · 우측 버튼 **RUN**(달리기 토글) / **LIGHT** / **E**

### 타이틀 화면
- 실제 수영장 홀을 천천히 유영하는 라이브 3D 카메라 + VHS 타이포그래피.
- **들어가기**(처음부터) / **수영장 홀 바로 보기** / **파스텔 들판 바로 보기** 구역 선택.

## 실행 방법
별도 빌드·서버 의존성 없이 정적 파일입니다. (ES 모듈 사용으로 `file://` 대신 로컬 HTTP 서버 필요)

```bash
cd /workspace
python3 -m http.server 8765 --bind 127.0.0.1
# 브라우저에서 http://127.0.0.1:8765/projects/dreamcore-backrooms/
```
- 미리보기/테스트용 URL 파라미터: `?play=0|1|2` (해당 구역 자동 시작), `&x=&z=&yaw=&pitch=`, `&touch=1`, `&hud=0`, `&q=high` (소프트웨어 렌더에서도 전체 품질 강제)

## 기술 스택
- **Three.js r160** — `vendor/three.module.js` (기존 `juso-3d` 로컬 번들 복사, CDN 0)
- **커스텀 포스트 프로세싱** (`js/post.js`, 외부 의존 0): 씬을 HDR `WebGLRenderTarget`(HalfFloat, 데스크톱 GPU는 MSAA 4×)에 렌더 후 4단계 파이프라인 — 밝은 영역 추출/다운샘플(1/4) → 분리형 가우시안 블러(9탭) → 와이드 헤일로(1/8) → 최종 합성 셰이더:
  - 약한 광각 캠코더 배럴 왜곡, 화면 가장자리로 갈수록 커지는 방사형 RGB 색수차(긴장 시 증폭)
  - 2스케일 소프트 블룸(형광등·채광창·하얀 문·CRT·EXIT 표지 주변 글로우)
  - ACES 필믹 톤매핑 + 구역별 컬러 그레이딩(콘트라스트 커브·채도·리프트/게인·분할 톤) + 비네팅
  - 아날로그 테이프 필름 그레인(휘도 가중 — 암부에 더 곱게) + 주사선 + 천천히 굴러가는 트래킹 노이즈 띠 + 텐션/관찰자 응시에 연동되는 수평 슬라이스 VHS 글리치
  - **Halation**(밝은 형광등·채광창 가장자리의 따뜻한 적황색 번짐 + 화이트 렌즈 글로우), **자동 노출 숨쉬기**(캠코더 AGC 호흡), **S-커브 콘트라스트**
  - MSAA가 없는 경로(모바일·소프트웨어 렌더)에는 경량 엣지 AA 내장. 성능을 위해 DPR 상한(데스크톱 1.75 / 모바일 1.5), 1/4·1/8 저해상도 블룸 패스
- **절차적 HDR IBL 환경맵** (`PMREMGenerator.fromScene`): 구역별 절차 환경(Level 0 따뜻한 형광등 룸 / Level 37 터콰이즈 타일 홀 + 채광창 3.4× HDR / Zone 2 노을 스카이돔)을 HalfFloat HDR로 구워 `scene.environment`에 적용 — 젖은 타일·기둥·대리석·튜브·물 표면이 주변 빛과 하늘을 반사
- **Sobel Normal Map** (`createNormalMapFromHeight`): Canvas 높이맵 → wrap 처리 3×3 Sobel 필터로 탄젠트 공간 노멀맵 생성(타일 4.5, 카펫 3.0, 천장 2.0, 벽지 1.2, 대리석 1.5, 잔디 2.0). 모든 MeshStandardMaterial에 `normalMap` 적용(천장은 알루미늄 T바 roughnessMap 추가)
- **PCFSoftShadowMap**: 수영장 홀 채광창 태양광(기둥·아치·채광창 프레임·튜브 그림자)과 들판 노을 태양광(아치·창문 구조물·눈동자 그림자)이 실제 방향성 있는 부드러운 그림자를 드리움
- **텍스처**: 전부 HTML5 Canvas 절차 생성 (`js/textures.js`) — 벽지·카펫·천장 타일(각각 albedo + bump + normalMap + roughness), 수영장 세라믹 타일 세트 4종(normalMap 포함), 카스틱, 대리석, 잔디, 꽃, 구름, 홍채, 시계, 그림자 데칼, 젖은 띠, 형광등 빛번짐 글로우, 수면 거품·기둥 거품 링, 문, EXIT 표지, VHS 테이프, 신광 패치, 관찰자 실루엣 등 34종
- **물**: `js/zones.js` 안의 커스텀 `ShaderMaterial` — 정점 파도 변위 + 이중 옥타브 파동 노멀 + Schlick 프레넬(F0=0.02) + Beer-Lambert 깊이 흡수색(vec3(0.85,0.22,0.14)) + 채광창 4개를 실제로 추적하는 절차 반사(hit-test) + 태양 스페큘러(pow 256×4.0)·물결 글린트, 선명한 카스틱이 비치는 반투명 수면, 수면 가장자리·기둥 밑 물거품 라인
- **부유 입자**: 채광창 빛줄기 속 먼지 입자(Level 37 150개) · 들판 꽃가루 보케(170개) · 손전등 렌즈 산란 헤이즈
- **카스틱·수면 접촉**: 타일 `MeshStandardMaterial`의 `onBeforeCompile`에 월드 좌표 기반 셰이더를 주입해 바닥·벽·기둥 하단에 애니메이션 물빛 무늬(카스틱)와 수면 부근 젖은 띠·광택 변화를 추가 드로우콜 없이 렌더
- **관찰자**: 전용 `ShaderMaterial`(페더 마스크 + fbm 노이즈 가장자리 + 글리치 슬라이스/색수차)
- **사운드**: 전부 Web Audio 절차 합성 (`js/audio.js`) — 구역별 앰비언스(형광등 60/120/180Hz 험·공조기, 수영장 잔향·패드 화음·물방울, 들판 바람·오르골), 표면별 발소리(카펫/물/풀), 수집·문·전환·엔딩 효과음, 긴장 드론·심장 박동·글리치. 첫 사용자 제스처 후 활성화, `M` 음소거
- **HUD/VHS 오버레이**: REC 타임코드·배터리/안정도 HUD·타이틀 타이포(색수차 텍스트 섀도). 패닉 상태의 CSS 화면 떨림/티어 강조만 남기고 주사선·그레인·색수차·비네팅은 셰이더로 이전
- **성능**: zone 0 천장등은 6개 동적 포인트 라이트 풀링 + `InstancedMesh` 트로퍼/빛번짐 글로우/그림자 데칼/잔디·들꽃, 모바일은 픽셀비율 제한(1.5)·블룸 저해상도 패스, 그림자 맵 1024(모바일·소프트 512)
- **소프트웨어 렌더(SwiftShader) 대응**: GPU 리포터로 소프트웨어 렌더를 감지하면 MSAA 생략 + 경량 AA, 내부 렌더 해상도 0.6배, IBL·그림자 맵·입자 패스 생략(`engine.soft`)으로 플레이 가능한 프레임 유지. `?q=high`로 소프트웨어에서도 전체 품질 강제(프리뷰 촬영용). 테스트 스크립트는 `--disable-gpu-watchdog` 플래그로 실행

## 파일 구조
```
projects/dreamcore-backrooms/
├─ index.html            # 타이틀·HUD·엔딩·리셋·로딩 DOM
├─ style.css             # VHS 오버레이, HUD, 타이틀, 모바일(390×844) 반응형
├─ favicon.svg
├─ vendor/three.module.js
├─ js/
│  ├─ textures.js        # Canvas 절차 텍스처(알베도 + bump + normal + roughness 세트) 34종
│  ├─ audio.js           # Web Audio 절차 사운드스케이프
│  ├─ zones.js           # 3개 구역 지오메트리·조명·그림자·IBL·콜라이더·관찰자 스폿·물 셰이더·카스틱 주입
│  ├─ post.js            # 커스텀 HDR 포스트 프로세싱 (블룸·halation·노출 숨쉬기·왜곡·색수차·그레이딩·그레인·VHS 글리치)
│  ├─ engine.js          # 렌더러/포스트 연결, 1인칭 컨트롤, 충돌, 관찰자/AI, 안정도, 전환·엔딩·리셋
│  └─ main.js            # DOM/HUD, 키보드·마우스·터치·조이스틱 입력, 테스트 훅(__dream)
├─ tests/
│  ├─ test-desktop.py    # Playwright Chromium 1280×720 (92개 항목)
│  ├─ test-mobile.py     # Playwright Chromium 390×844 터치 (49개 항목)
│  └─ capture-previews.py
└─ previews/             # 1920×1080 데스크톱 10장 + 1170×2532 모바일 4장
```

## 테스트
SwiftShader 소프트웨어 WebGL 환경에서 실행 (`LD_LIBRARY_PATH=/workspace/tools/sysroot/usr/lib/x86_64-linux-gnu`).

```bash
cd /workspace
LD_LIBRARY_PATH=/workspace/tools/sysroot/usr/lib/x86_64-linux-gnu \
  python3 projects/dreamcore-backrooms/tests/test-desktop.py
LD_LIBRARY_PATH=/workspace/tools/sysroot/usr/lib/x86_64-linux-gnu \
  python3 projects/dreamcore-backrooms/tests/test-mobile.py
```
각 테스트는 내장 HTTP 서버를 스스로 띄웁니다. 검증 항목: 타이틀 라이브 카메라, 진입, 이동·달리기, 충돌(미로 벽·수영장 외벽·아치 통과), 시점 회전, 손전등, 음소거, 조각 수집/잠긴 문/해제 문, 구역 전환(0→1→2), 관찰자 시선·긴장·회복·자동 출현, 안정도 0 리셋, 엔딩·재시작, 구역 선택, 모바일 레이아웃(오버플로 없음)·조이스틱·터치 회전·버튼, 콘솔 에러 0 / 404 0 / 외부 요청 0.

- **최종 결과: Desktop 92/92 · Mobile 49/49 통과** (콘솔 에러 0, 실패 요청 0, 외부 요청 0) — 실사화 v3(IBL·normalMap·그림자·halation) 후 재검증
- `capture-previews.py`는 인자로 접두어를 주면 해당 샷만 촬영합니다(예: `capture-previews.py 04 07 08`). 샷마다 새 브라우저를 띄워 `?q=high` 전체 품질로 촬영합니다.

## 프리뷰 (`previews/`)
| 파일 | 내용 |
|---|---|
| `01_title.png` | 타이틀 (라이브 수영장 홀 배경) |
| `02_zone1_lobby.png` | Zone 0 노란 복도 · 3D 베젤 형광등 · 젖은 카펫 · CRT TV · 문 |
| `03_zone1_fragment.png` | 기억의 조각(VHS TAPE 037) 수집 프롬프트 |
| `04_zone2_pool_hall.png` | **Zone 1 수영장 홀 대표 샷** (채광창·빛줄기·카스틱 물·타일 아치) |
| `05_zone2_pool_arcade.png` | Zone 1 옆 회랑 · 사다리 · 채광 창 · 카스틱 · 조각 |
| `06_zone2_pool_side.png` | Zone 1 천장 채광창과 출구 문 |
| `07_zone2_observer.png` | 아치 사이의 관찰자(페더 실루엣) + 긴장 VHS 글리치 |
| `08_zone3_field.png` | Zone 2 파스텔 들판 · 아치 게이트 거리 · 시계 · 창문 구조물 · 하얀 문 |
| `09_zone3_white_door.png` | 아치 게이트 너머 언덕 위 하얀 문 (조각 4/4) |
| `10_ending.png` | 엔딩 「깨어남」 |
| `11_mobile_title.png` | 모바일 타이틀 (390×844) |
| `12_mobile_pool.png` | 모바일 수영장 홀 플레이 |
| `13_mobile_lobby.png` | 모바일 노란 복도 플레이 |
| `14_mobile_field.png` | 모바일 파스텔 들판 플레이 |
