import cv2
import numpy as np

h, w = map(int, input().split())
rgb = np.array([[list(bytes.fromhex(c)) for c in input().split()]
                for _ in range(h)], dtype=np.uint8)
mask = cv2.inRange(rgb, (180, 100, 30), (255, 200, 100))
opened = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8),
                          borderType=cv2.BORDER_CONSTANT, borderValue=0)
_, labels, stats, _ = cv2.connectedComponentsWithStats(opened, connectivity=8)
boxes = sorted((int(x), h - int(y + height), int(width), int(height), int(area))
               for x, y, width, height, area in stats[1:])
print(len(boxes))
for box in boxes:
    print(*box)
