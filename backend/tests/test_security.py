from app import security


def test_password_hash_verifies_and_is_argon2id():
    hashed = security.hash_password("a long enough password")
    assert hashed.startswith("$argon2id$")
    assert security.verify_password(hashed, "a long enough password")
    assert not security.verify_password(hashed, "wrong")


def test_session_tokens_differ_and_hash_matches():
    (a, a_hash), (b, _) = security.new_session_token(), security.new_session_token()
    assert a != b
    assert security.hash_token(a) == a_hash != a
