# 또 처음부터라고? — 출제자용

예상 난이도 Bronze II · 시뮬레이션

## 풀이

현재 경험치와 마지막 저장값을 따로 둔다. 사망 시 두 값의 차이를 누적한 뒤 현재 경험치를 복구한다. 죽기 직전과 복구 직후의 경험치가 같아도 사망 횟수는 증가한다. 전체 획득량은 항상 현재 경험치와 누적 손실의 합이다.

시간 O(N), 추가 공간 O(1). 전체 획득량이 최대 100억이므로 고정 폭 정수 언어에서는 64비트 정수를 사용한다.

```python
current = saved = lost = deaths = 0
for _ in range(int(input())):
    event = input().split()
    if event[0] == "EXP":
        current += int(event[1])
    elif event[0] == "SAVE":
        saved = current
    else:
        lost += current - saved
        current = saved
        deaths += 1

print(current, lost, deaths)
```

## 발표 질문

DIE를 처리할 때 현재 경험치를 먼저 복구해 버리면 어떤 정보를 잃게 될까?

## 예제 1 · 같은 지점으로 반복 회귀

입력

```text
8
EXP 100
SAVE
EXP 50
DIE
EXP 30
DIE
EXP 200
SAVE
```

출력

```text
300 80 2
```

## 내부 1 · 첫 사건이 사망

입력

```text
1
DIE
```

출력

```text
0 0 1
```

## 내부 2 · 저장 전 연속 사망

입력

```text
6
EXP 15
DIE
DIE
EXP 40
SAVE
EXP 7
```

출력

```text
47 15 2
```

## 내부 3 · 저장 지점 갱신과 누적 손실

입력

```text
10
EXP 20
SAVE
EXP 8
DIE
EXP 11
SAVE
EXP 6
DIE
DIE
EXP 4
```

출력

```text
35 14 3
```

## 내부 4 · 사망 없이 연속 저장

입력

```text
5
SAVE
EXP 1000000
SAVE
SAVE
EXP 1
```

출력

```text
1000001 0 0
```
