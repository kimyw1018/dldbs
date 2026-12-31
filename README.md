# OP-ART AUDIO VISUALIZER

검은 배경(`#000000`)과 네온 그린(`#00FF66`) 대비를 활용한 실시간 옵아트(Op-Art) 오디오 비주얼라이저 웹 애플리케이션입니다.
외부 런타임 의존성 없이 순수 HTML/CSS/JavaScript와 브라우저 내장 API만으로 동작합니다.

- **라이브 데모 (GitHub Pages)**: [https://kimyw1018.github.io/dldbs/](https://kimyw1018.github.io/dldbs/)

## 주요 기능

### 3가지 비주얼 모드
| 번호 | 모드 | 설명 |
| --- | --- | --- |
| `01` | **웨이브 구** | 위도선 기반의 S-커브·하모닉 파형으로 구성된 유사 3D 스피어 |
| `02` | **메타볼** | `blur` + `contrast` 필터와 `mix-blend-mode: multiply`로 구현한 구이(gooey) 메타볼과 기하학 가이드 라인 |
| `03` | **스트라이프** | 저음·중음·고음에 반응해 두께·간격·회전 속도가 변하는 이중 원형 옵아트 스트라이프 |

### 오디오 입력 및 제어
- **내장 데모 비트 신스**: 124 BPM 16스텝 패턴(Kick, Clap, Closed/Open Hi-Hat, Bass, Pluck) 실시간 합성
- **로컬 음원 파일 재생**: 파일 선택 버튼 또는 화면 드래그 앤 드롭 (`MP3`, `WAV`, `OGG`, `M4A`, `FLAC`)
- **볼륨 조절 / 음소거**: `outputGain`을 `AnalyserNode` 뒤에 배치해 음소거 중에도 비주얼 반응 유지
- **재생 상태 및 에러 토스트**: 재생·로드 중일 때만 좌상단에 트랙명 표시(대기 시 미표시), 미지원·손상 파일 및 재생 실패 시 토스트 안내
- **UI 숨기기 / 전체화면**: 시연·캡처용 젠 모드(`H`) 및 전체화면 전환(`F`)
- **탐색 바(Seek Bar)**: 로컬 음원 로드 시 재생 위치 이동 및 시간 표시
- **민감도 조절**: `0.4x` ~ `2.4x` 실시간 입력 게인 스케일링
- **저음 에너지 미터**: 실시간 Bass 대역 강도 표시

### 단축키
| 키 | 동작 |
| --- | --- |
| `1` | 01 웨이브 구 모드 |
| `2` | 02 메타볼 모드 |
| `3` | 03 스트라이프 모드 |
| `Space` | 재생 / 일시정지 |
| `M` | 음소거 전환 |
| `H` | UI 숨기기 / 표시 |
| `F` | 전체화면 전환 |

## 기술 스택

| 영역 | 기술 | 용도 |
| --- | --- | --- |
| 마크업 | **HTML5** | 시맨틱 레이아웃, `<canvas>`, `<input type="range">`, `<input type="file">` |
| 스타일 | **CSS3** | CSS Custom Properties, Flexbox, 미디어 쿼리, `filter: blur() contrast()`, `mix-blend-mode: multiply` |
| 로직 | **Vanilla JavaScript (ES6+)** | 모듈화된 IIFE 및 `window.OpArt` 네임스페이스 기반 상태·렌더링 관리 (`file://` 직접 실행 호환) |
| 그래픽 | **Canvas 2D API** | DPR 대응 고해상도 실시간 벡터 렌더링, `clip()`, `arc()`, `requestAnimationFrame` 60fps 루프 |
| 오디오 | **Web Audio API** | `AudioContext`, `AnalyserNode`(FFT 1024), `GainNode`(분석/출력 분리), `OscillatorNode`, `BiquadFilterNode`, `BufferSourceNode`, `MediaElementAudioSourceNode` |
| 파일 처리 | **Web File API / Drag & Drop API** | `URL.createObjectURL` 기반 로컬 음원 로드 및 드래그 앤 드롭 |
| 브라우저 API | **Fullscreen API** | 전체화면 전환(`requestFullscreen` / `exitFullscreen`) |
| 배포 / 개발 서버 | **GitHub Pages / Node.js (`http`, `fs`, `path`)** | 정적 배포 및 외부 패키지 없는 로컬 dev 서버 (`server.js`) |

## 주파수 대역 매핑

`AnalyserNode`(`fftSize: 1024`)에서 추출한 주파수 데이터를 3개 대역으로 분할하고 attack/release 스무딩과 킥 트랜지언트(beat) 검출을 적용합니다.

- **Bass (`24 ~ 175 Hz`)**: 도형 크기 팽창, 선 굵기, 비트 펄스 임펄스
- **Mid (`175 ~ 2,200 Hz`)**: 파형 진폭, 스크롤 속도, 공전 가속
- **High (`2,200 ~ 11,500 Hz`)**: 미세 리플, 회전 가속, 외곽 링/틱 밝기

## 프로젝트 구조

```text
.
├── index.html                 # 엔트리 HTML
├── css/
│   └── style.css              # 전체 레이아웃 및 HUD 스타일
├── js/
│   ├── audio.js               # Web Audio 엔진, 데모 신스, 대역 분석
│   ├── app.js                 # DOM 바인딩, 이벤트, 리사이즈, 메인 루프
│   └── visualizers/
│       ├── sphere.js          # 01 웨이브 구 렌더러
│       ├── metaball.js        # 02 메타볼 렌더러
│       └── stripes.js         # 03 스트라이프 렌더러
├── server.js                  # 제로 의존성 로컬 개발 서버
├── package.json               # npm 스크립트 정의 (dev / start)
└── README.md
```

## 실행 방법

### 1. 개발 서버로 실행 (Node.js)
별도의 `npm install` 없이 바로 실행됩니다.

```bash
npm run dev
```

브라우저에서 `http://127.0.0.1:3000` 접속 (`PORT` 환경 변수로 포트 변경 가능)

### 2. 파일 직접 열기
ES 모듈 대신 일반 `<script>` 순서 로드를 사용하므로 `index.html`을 브라우저로 직접 열어도 CORS 오류 없이 동작합니다.
