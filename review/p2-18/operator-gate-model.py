"""Pure review-only gate model; no network, credentials or publisher execution."""
SHA='ba7f396ea24f0d2c561a2f5dfda6670349e5d292'
PROJECT='salmcnhexlftrgtiryyo'
def decision(*,sha,project,clean,credential_verified,approved,isolated,dependency_verified,phase,integrity=False,https=False,bootstrap=False,receipt=False,ambiguous=False):
    if not (sha==SHA and project==PROJECT and all(x is True for x in (clean,credential_verified,approved,isolated,dependency_verified))): return 'STOP'
    if ambiguous: return 'STOP_READBACK'
    if receipt: return 'STOP_ALREADY_CONFIRMED'
    if phase=='prepare': return 'STOP_ALREADY_PREPARED' if integrity else 'REVIEW_PREPARE'
    if phase=='confirm-public' and integrity is True and https is True and bootstrap is True: return 'REVIEW_CONFIRM'
    return 'STOP'
if __name__=='__main__':
    base=dict(sha=SHA,project=PROJECT,clean=True,credential_verified=True,approved=True,isolated=True,dependency_verified=True,phase='prepare')
    cases=[({},'REVIEW_PREPARE'),({'sha':'wrong'},'STOP'),({'project':'foreign'},'STOP'),({'clean':False},'STOP'),({'credential_verified':False},'STOP'),({'credential_verified':'yes'},'STOP'),({'approved':False},'STOP'),({'isolated':False},'STOP'),({'dependency_verified':False},'STOP'),({'integrity':True},'STOP_ALREADY_PREPARED'),({'phase':'confirm-public'},'STOP'),({'phase':'confirm-public','integrity':True,'https':True},'STOP'),({'phase':'confirm-public','integrity':True,'https':True,'bootstrap':True},'REVIEW_CONFIRM'),({'receipt':True},'STOP_ALREADY_CONFIRMED'),({'ambiguous':True},'STOP_READBACK'),({'phase':'unknown'},'STOP')]
    for i,(delta,want) in enumerate(cases):
        got=decision(**(base|delta)); assert got==want,(i,got,want)
    print(f'PASS {len(cases)}/{len(cases)} synthetic gate decisions')
