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
