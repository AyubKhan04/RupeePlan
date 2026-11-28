import pytest

from app.rates_store import RatesStore


@pytest.fixture()
def store(tmp_path):
    return RatesStore(tmp_path / "test.db")


@pytest.fixture()
def rates(store):
    return store.current()
