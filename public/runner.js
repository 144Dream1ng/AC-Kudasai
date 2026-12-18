importScripts("/py/pyodide.js");
let py;
async function init() {
  py = await loadPyodide({ indexURL: "/py/" });
  await py.loadPackage(self.name === "opencv" ? "opencv-python" : "numpy");
  if (self.name === "opencv") py.runPython("import cv2; del cv2");
  postMessage({ ready: true });
}
init().catch((e) => postMessage({ error: String(e) }));
onmessage = ({ data }) => {
  try {
    py.globals.set("_code", data.code);
    py.globals.set("_input", data.input);
    const start = performance.now();
    const result = py.runPython(`
import io, sys, traceback, json
def _run(src, stdin):
    class Output(io.StringIO):
        def write(self, s):
            if self.tell()+len(s)>16384:
                raise ValueError("출력이 너무 깁니다")
            return super().write(s)
    old=sys.stdin,sys.stdout,sys.stderr
    out=Output()
    sys.stdin,sys.stdout,sys.stderr=io.StringIO(stdin+'\\n'),out,out
    error=''
    try:
        exec(compile(src,'main.py','exec'),{'__name__':'__main__'})
    except SystemExit as e:
        if e.code: error=str(e)
    except BaseException as e:
        error=''.join(traceback.format_exception(type(e),e,e.__traceback__.tb_next))[-1600:]
    finally:
        sys.stdin,sys.stdout,sys.stderr=old
    return json.dumps(dict(output=out.getvalue().rstrip(),error=error))
_run(_code,_input)
`);
    postMessage({ ...JSON.parse(result), elapsed: performance.now() - start });
  } catch (e) {
    postMessage({ error: String(e) });
  }
};
