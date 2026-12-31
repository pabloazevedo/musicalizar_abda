"""WhatsApp message job worker."""

import logging
import time

from app.db.session import SessionLocal
from app.services.whatsapp_settings import run_worker_cycle

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("worker")


def main() -> None:
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logger.info("WhatsApp worker started")
    while True:
        n = 0
        try:
            with SessionLocal() as db:
                n = run_worker_cycle(db)
                if n:
                    logger.info("Processed %s jobs", n)
        except Exception:  # noqa: BLE001
            logger.exception("Worker loop error")
        if not n:
            time.sleep(2)


if __name__ == "__main__":
    main()
