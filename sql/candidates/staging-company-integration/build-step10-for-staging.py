"""Emit Work 1 step 10 with the checked specialist activity preflight."""
from hashlib import sha256
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parent
source = (root / "10-canonical-missing-modules.sql").read_bytes()
expected = "35834a08d6ba3d961f671fca22e76635d143fd6037930de970f550d7748e024d"
if sha256(source).hexdigest() != expected:
    sys.exit("Unexpected Work 1 step 10 checksum")

block = re.compile(rb"DO \$preflight\$[\s\S]+?END \$preflight\$;")
adapted = block.findall((root / "00-preflight-after-specialist-activity.sql").read_bytes())
if len(adapted) != 1 or len(block.findall(source)) != 1:
    sys.exit("Expected one preflight block in each source")
sys.stdout.buffer.write(block.sub(lambda _: adapted[0], source))
