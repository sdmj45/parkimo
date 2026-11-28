import subprocess,json,sys,time
def get(url,params=None,tries=8,timeout=90):
    for i in range(tries):
        cmd=['curl','-s','-L','--compressed','-m',str(timeout),'-G',url]
        for k,v in (params or {}).items(): cmd+=['--data-urlencode',f'{k}={v}']
        cmd+=['-w','\n%{http_code}']
        r=subprocess.run(cmd,capture_output=True)
        out=r.stdout
        body,_,code=out.rpartition(b'\n')
        if code==b'200': return body
        time.sleep(2)
    return None
def J(url,params=None,**k):
    b=get(url,params,**k)
    return json.loads(b) if b else None
