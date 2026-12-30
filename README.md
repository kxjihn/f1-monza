# F1 Monza (웹 레이싱 게임)

`index.html` 하나로 도는 팬 제작 비공식 게임입니다. 소스는 `source/`에 있습니다.
Formula 1, FIA, 각 팀·서킷과 관계가 없으며 해당 이름과 상표는 각 권리자의 것입니다.

## 조작
게임 안 안내를 따라 주세요. 친구와 함께 달리기: 방장이 새 방을 만들고 6자리 번호를 알려 주면 친구가 그 번호로 들어옵니다. 방은 방장 브라우저에서 돌아가므로 방장은 탭을 열어 두고 화면에 띄워 두세요. 서로를 찾을 때는 공개 PeerJS 서버를 쓰며, 일부 학교·회사 인터넷에서는 연결이 안 될 수 있습니다.

## 출처와 라이선스
- 트랙 중심선·폭·레이싱 라인: [TUMFTM/racetrack-database](https://github.com/TUMFTM/racetrack-database) (LGPL-3.0, `source/tum_LICENSE`, `source/GPL-3.0.txt`). 변환 방법은 `source/tools/track.py`, 결과는 `source/src/monza.json`.
- 트랙 데이터의 원천에는 © [OpenStreetMap](https://www.openstreetmap.org/copyright) 기여자의 데이터가 포함됩니다 (ODbL).
- 지리 정렬: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT)
- 지형 고도: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) ([출처 목록](https://github.com/tilezen/joerd/blob/master/docs/attribution.md))
- [PeerJS](https://github.com/peers/peerjs) (MIT)
- [three.js](https://github.com/mrdoob/three.js) (MIT)
- 글꼴 [Pretendard](https://github.com/orioncactus/pretendard), [Barlow Condensed](https://github.com/jpt/barlow) (SIL OFL 1.1)

## 빌드
```
cd source && npm install && npm run build:site   # dist/site/index.html 생성
```
