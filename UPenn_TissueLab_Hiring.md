# Take-Home Challenge: Radiology Image Viewer & Async Processing Service  
**Duration:** 24 hours  
**Tech Stack:** Next.js (frontend) | FastAPI (backend)

---

Dear Candidate,

Thank you very much for your time and interest in our position. We truly appreciate your effort in completing this short take-home challenge. And this will be the **only interview round**.

It is ok if you don’t have enough time to finish all parts, feel free to **describe your design ideas, trade-offs, or possible optimization** in the `README.md` — we value clear reasoning and problem-solving skills just as much as working code.

---

## 🎯 Goal
Build a minimal but functional **Radiology Image Viewer System** that supports **multi-modal medical images** (2D, 3D, PNG/DCM/NIfTI), provides **multi-user isolation**, and performs **asynchronous image processing**.

---

## 🧩 Core Requirements

### 1️⃣ Multi-Modal Image Viewer (Frontend – Next.js)
- Support uploading / viewing:
  - **2D DICOM (.dcm)**
  - **2D PNG/JPG**
  - **3D NIfTI (.nii / .nii.gz)**
- You may use any open-source library.
- Allow **multi-window viewing** for different image series or slices when.
- Ensure **multi-user session isolation** — each user should only see their own data.
- Testing isolation using the `X-User-ID` header.

---

### 2️⃣ Backend (FastAPI)
Provide the following APIs:
- `POST /jobs` → submit one or more image processing tasks  
- `GET /jobs/{job_id}` → query job status  
- `GET /tasks/{task_id}` → (optional) query a single task  

When a job is submitted:
- Each job should have a unique `job_id`.
- A worker should perform some CPU-intensive task (e.g., Gaussian blur, resize, fake mask generation).
- The job status should be tracked asynchronously and reported to the frontend.

---

### 3️⃣ Real-Time Status Tracking
- The frontend should display per-task progress (via polling or WebSocket).  
- Example job states: `PENDING → RUNNING → SUCCEEDED / FAILED`

---

## 💡 Bonus Features (Optional)

### 🥇 Bonus 1 — Concurrency Control & Observability
- Implement **rate limiting** using:
  - `asyncio.Semaphore` *or* Redis token bucket.  
- Expose **Prometheus metrics**:
  - `queue_depth`, `worker_active_tasks`, `task_latency_seconds`, etc.  
- Add a small **dashboard** visualizing:
  - Average task latency per minute  
  - Active workers / queue depth

---

### 🥈 Bonus 2 — DAG Workflow Visualization
- Let users compose image-processing pipelines as a **DAG** (like OpenAI Agent Builder).  
  Example: `Blur → Resize → Segment`
- Visualize and execute steps sequentially or in parallel according to the graph.

---

### 🥉 Bonus 3 — Radiology Image Segmentation
- Integrate **[TotalSegmentator](https://github.com/wasserth/TotalSegmentator)** for medical image segmentation.
- Display the segmented 3D masks in the viewer.
- Also ensure **multi-user session isolation** — each user should only see their own data.

---

### 🏅 Bonus 4 — Deployment
- Provide a `docker-compose.yml` including all services:
  - frontend, backend, Redis, Celery worker, Prometheus, Grafana  
- Or optionally deploy to a live environment.

---

## 📦 Deliverables
Please include the following in your submission:
- A public GitHub repository containing your source code  
- `README.md` with:
  - Setup instructions (`docker-compose up` or local commands)  
  - A short section describing how you would **scale** the system for 10× more users  
  - A short section on **testing** and **monitoring** in production  
- API documentation (Swagger / OpenAPI)
- Demo screenshots or short screen recording (optional)
- Clean, modular, and readable code

---

Thank you again for your time and effort — we’re looking forward to seeing your work.  
Good luck, and happy coding! 🚀
