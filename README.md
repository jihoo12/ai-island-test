# Ollama Swarm Test

로컬 Ollama의 **Qwen3 0.6B** 에이전트 여러 개에게 질문하거나, 산수 문제로 단일 에이전트와 스웜을 비교하는 실험이에요.
Docker Swarm이나 별도 에이전트 프레임워크는 쓰지 않아요. Python 3.9+ 표준 라이브러리와 Ollama만 있으면 됩니다.

## 실행

[Ollama](https://ollama.com/download)를 설치하고 실행하세요. 서버가 떠 있지 않다면 별도 터미널에서 `ollama serve`를 실행합니다.

```sh
git clone https://github.com/jihoo12/ollama-swarm-test.git
cd ollama-swarm-test
ollama pull qwen3:0.6b
python3 swarm_test.py --ask
```

## 웹 UI로 대화 지켜보기

CLI 대신 브라우저에서 에이전트들이 답하는 과정을 실시간으로 볼 수 있어요. 추가 패키지 없이 같은 Python 표준 라이브러리만 쓰고, 기본값으로 내 컴퓨터(`127.0.0.1`)에만 열려요.

```sh
python3 swarm_test.py --web
# Swarm web UI: http://127.0.0.1:8000
```

브라우저에서 접속해 질문하면 답변자별 카드가 생기고, 각 답변이 토큰 단위로 흘러나와요. 이어서 각 답변자가 누구에게 투표했는지와 표 집계가 막대로 표시되고, 가장 많은 표를 받은 답변이 종합자 카드에 최종 답변으로 나와요. `--think`를 붙이면 접을 수 있는 추론 과정도 볼 수 있고, 생성 중에는 `중단` 버튼으로 스트림을 끊을 수 있어요.

```sh
python3 swarm_test.py --web --think --workers 5 --port 8080
python3 swarm_test.py --web --bind 0.0.0.0 --port 8080   # 같은 네트워크에 공개 (주의)
```

웹 UI는 `/api/info`와 `/api/ask`(Server-Sent Events)만 제공해요. 질문마다 독립적으로 스웜을 실행하며, `--bind`를 바꾸지 않으면 외부에서 접속할 수 없어요.

## 스웜에게 질문하기

`You>`가 뜨면 질문을 입력하세요. `--workers`명(기본 3명)의 답변자가 같은 질문에 각각 답한 뒤, 서로의 답변에 투표해요. 표는 Python이 집계하고, 가장 많은 표를 받은 답변이 종합자 카드의 최종 답변이 돼요. 각 답변과 투표가 실시간으로 표시되고, 질문마다 새로 시작하며, `/quit`으로 종료해요.

답변자마다 temperature를 `0.2`부터 `1.0`까지 나눠 줘서 같은 질문에도 조금씩 다른 답을 만들어요. 웹 UI 카드에는 `temp 0.6`처럼 표시돼요. 투표 요청과 산수 테스트는 비교를 위해 temperature 0으로 실행해요.

```sh
python3 swarm_test.py --ask "ext4와 Btrfs의 차이를 초보자에게 설명해줘."
python3 swarm_test.py --think --ask
python3 swarm_test.py --json --ask "스냅샷과 백업은 어떻게 달라?" > result.json
```

`--think`는 Ollama가 보내는 추론 텍스트도 보여줘요. 동률이면 먼저 나온 답변을 기준으로 하고, 화면에는 동률로 표시해요. 작은 모델이 투표 형식을 맞히지 못하면 그 표는 기권으로 처리하고, 유효표가 하나도 없으면 첫 번째 답변을 최종 답변으로 써요. 스웜은 인터넷이나 도구를 사용하지 않으며, 여러 에이전트가 같은 답을 해도 정답이라는 뜻은 아니에요.

## 산수 테스트

`python3 swarm_test.py`로 기존 테스트를 실행할 수 있어요. 산수 테스트의 기본 실행은 워밍업, 단일 에이전트, 각 워커, 마지막 합산 에이전트에게 보낸 질문과 모델이 돌려주는 답변 조각을 터미널에 바로 표시해요. 여러 워커가 동시에 답하면 이름표가 바뀌고, 마지막에 정답 여부와 시간이 나와요. 산수 테스트라 답이 숫자 하나인 게 정상이에요. Qwen이 별도로 내보내는 추론 텍스트까지 보려면 `--think`를 붙이세요.

같은 문제로 스웜만 돌리거나, 실시간 화면 없이 JSON 결과만 저장할 수도 있어요.

```sh
python3 swarm_test.py --mode swarm --workers 3 --seed 42
python3 swarm_test.py --mode swarm --think
python3 swarm_test.py --json --workers 4 --seed 7 > result.json
```

## 무엇을 비교하나요?

- **Single**: 모델 한 번 호출로 전체 숫자를 더해요.
- **Swarm**: 같은 모델의 독립 요청을 동시에 보내 각 워커에게 숫자 일부를 맡겨요. 마지막 모델 호출은 워커의 소계만 받아 최종 합을 구해요.
- **검증**: Python이 각 답을 채점해요. `swarm.reducer.matches_worker_sum`과 각 워커의 `correct`를 같이 보면 소계 계산이 틀렸는지, 마지막 합산이 틀렸는지 구분할 수 있어요. 워커가 정수 하나를 내놓지 못하면 그 사실을 기록하고 마지막 호출은 건너뜁니다.

첫 요청은 워밍업이며 시간에서 제외해요. 각 요청의 경과 시간, 출력 토큰 수(Ollama가 제공할 때), 스웜 전체 시간이 `--json` 보고서에 나와요. 요청은 동시에 보내지만 Ollama가 실제로 동시에 처리하는지는 서버 설정과 메모리에 따라 달라요. 이 실험은 협업 흐름을 확인하는 작은 산수 스모크 테스트이지, 모델의 종합 성능 벤치마크는 아니에요. 연결/API 오류는 종료 코드 1이고, 모델 오답은 터미널 요약이나 JSON의 `correct`로 확인해요.

## 모델 없이 실행 흐름 검증

```sh
python3 -m unittest -v
```

모의 Ollama 서버로 실시간 출력, HTTP 요청, 워커 결과 전달, 채점, 잘못된 출력 처리, 투표 파싱과 웹 UI의 SSE 스트림을 검사해요. 실제 Qwen 응답은 위 실행 명령으로 확인하세요.
