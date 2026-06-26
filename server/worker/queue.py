from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable

_executor = ThreadPoolExecutor(max_workers=2)


def submit_background_task(func: Callable[..., Any], *args: Any, **kwargs: Any):
    return _executor.submit(func, *args, **kwargs)
