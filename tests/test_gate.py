from api.index import gate
def test_gate():
    assert gate("Need a  Login page", "need a login page") == [0, 18]
    assert gate("catalogue", "cat") is None

def test_tamil_and_redaction():
    from api.index import redact, utf16
    assert gate("வேண்டும் app", "வேண்ட") is None
    assert redact("password is abc123, PAN ABCDE1234F, a@okaxis") == "password is [PASSWORD] PAN [PAN], [UPI]"
    assert utf16("🎂 ok", [2, 4]) == [3, 5]
