"""Every run gets its own empty state folder, whichever test file is imported first."""
import os, tempfile
TMP = tempfile.mkdtemp()
os.environ.setdefault("EL_VAR", os.path.join(TMP, "var")); os.environ.setdefault("EL_ETC", os.path.join(TMP, "etc"))
