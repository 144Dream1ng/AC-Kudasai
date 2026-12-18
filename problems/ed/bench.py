from pathlib import Path
import subprocess,sys,time
from os import name

def peak(p):
    if name=="nt":
        import ctypes as c
        buf=(c.c_size_t*12)()
        if not c.windll.psapi.GetProcessMemoryInfo(c.c_void_p(int(p._handle)), c.byref(buf),c.sizeof(buf)):return 0
        return buf[8//c.sizeof(c.c_size_t)]
    try:
        for line in Path(f"/proc/{p.pid}/status").read_text().splitlines():
            if line.startswith("VmHWM:"):return int(line.split()[1])*1024
    except OSError:pass
    return 0

if __name__=="__main__":
    for f in sorted(Path("tests").glob("*.in")):
        start=time.perf_counter()
        with f.open('rb') as inp:
            p=subprocess.Popen([sys.executable,"-B","solution.py"], stdin=inp,stdout=subprocess.PIPE)
            high=0
            while p.poll() is None:
                high=max(high,peak(p))
                time.sleep(.02)
            high=max(high,peak(p))
            got=p.communicate()[0].decode().strip().splitlines()
        assert p.returncode==0 and got==f.with_suffix(".out").read_text().strip().splitlines(),f
        print(f.name,round(time.perf_counter()-start,3),round(high/1048576,2),flush=True)
