
import streamlit as st
import pandas as pd

from Database.office import (
    get_events,
    get_active_tracks,
    get_camera_session,
    get_employees,
    get_tracking_mappings,
    map_tracking_to_employee
)

st.set_page_config(
    page_title="Nexora | AI CCTV",
    page_icon="📹",
    layout="wide"
)

# ---------- DARK THEME ----------

st.markdown("""
<style>
.stApp {
    background: linear-gradient(135deg, #080d18, #111827);
    color: #e5e7eb;
}

.block-container {
    padding-top: 2rem;
    padding-bottom: 2rem;
}

h1, h2, h3 {
    color: #f8fafc;
}

.metric-card {
    background: #172033;
    padding: 22px;
    border: 1px solid #26344d;
    border-radius: 14px;
}

.metric-label {
    color: #94a3b8;
    font-size: 14px;
}

.metric-value {
    color: #ffffff;
    font-size: 30px;
    font-weight: 700;
}

div[data-testid="stDataFrame"] {
    border: 1px solid #26344d;
    border-radius: 10px;
}
</style>
""", unsafe_allow_html=True)


# ---------- HEADER ----------

st.title("📹 AI CCTV Monitoring")
st.caption("OFFICE INTELLIGENCE / ACTIVITY & SECURITY OVERVIEW")

st.divider()


@st.fragment(run_every="5s")
def dashboard_content():

    # ---------- LOAD DATABASE ----------

    events = get_events()

    df = pd.DataFrame(
    events,
    columns=[
        "ID",
        "Person ID",
        "Activity",
        "Timestamp",
        "Confidence",
        "Employee ID"
    ]
)

    if not df.empty:
        df["Identity"] = df["Employee ID"].fillna("UNKNOWN")

    if not df.empty:
        df["Timestamp"] = pd.to_datetime(
            df["Timestamp"], errors="coerce"
        )

        df = df.sort_values(
            "Timestamp", ascending=False
        )

    # ---------- EMPLOYEE MAPPING ----------

    st.subheader("👤 Employee Identification")

    session_id = get_camera_session()

    if session_id:

        active_ids = get_active_tracks(session_id)
        employees = get_employees()
        mappings = dict(get_tracking_mappings(session_id))

        employee_options = {
            emp_id: name for emp_id, name in employees
        }

        employee_options["VISITOR"] = "Visitor"
        employee_options["UNKNOWN"] = "Unknown"

        if active_ids:

            for track_id in active_ids:

                st.write(f"Detected Person: YOLO ID {track_id}")

                current = mappings.get(
                    track_id, "UNKNOWN"
                )

                if current not in employee_options:
                    current = "UNKNOWN"

                options = list(employee_options.keys())

                selected = st.selectbox(
                    f"Assign identity to ID {track_id}",
                    options=options,
                    format_func=lambda x: (
                        f"{x} - {employee_options[x]}"
                    ),
                    index=options.index(current),
                    key=f"employee_{session_id}_{track_id}"
                )

                if st.button(
                    f"Save Mapping for ID {track_id}",
                    key=f"save_{session_id}_{track_id}"
                ):

                    map_tracking_to_employee(
                        session_id,
                        track_id,
                        selected
                    )

                    st.success(
                        f"YOLO ID {track_id} assigned to {selected}"
                    )

        else:
            st.info("No people currently detected.")

    else:
        st.warning("Camera pipeline is not running.")

    st.divider()

    # ---------- KEY METRICS ----------

    if df.empty:
        st.info("No activity records available yet.")
        return

    total_entries = len(
        df[df["Activity"] == "ENTRY"]
    )

    total_exits = len(
        df[df["Activity"] == "EXIT"]
    )

    phone_alerts = len(
        df[df["Activity"] == "PHONE_USE"]
    )

    people_detected = df["Person ID"].nunique()

    col1, col2, col3, col4 = st.columns(4)

    metrics = [
        (col1, "TOTAL ENTRIES", total_entries),
        (col2, "TOTAL EXITS", total_exits),
        (col3, "PHONE ALERTS", phone_alerts),
        (col4, "TRACKED IDS", people_detected)
    ]

    for col, label, value in metrics:

        with col:
            st.markdown(f"""
            <div class="metric-card">
                <div class="metric-label">{label}</div>
                <div class="metric-value">{value}</div>
            </div>
            """, unsafe_allow_html=True)

    st.divider()

    # ---------- PHONE LEADERBOARD ----------

    st.subheader("📱 Phone Alert Leaderboard")

    phone_df = df[
        df["Activity"] == "PHONE_USE"
    ]

    if not phone_df.empty:

        phone_ranking = (
            phone_df.groupby("Identity")
            .size()
            .reset_index(name="Phone Alerts")
            .sort_values("Phone Alerts", ascending=False)
        )

        top_person = phone_ranking.iloc[0]

        left, right = st.columns([1, 2])

        with left:
            st.markdown(f"""
            <div class="metric-card">
                <div class="metric-label">HIGHEST PHONE ALERTS</div>
                <div class="metric-value">
                    {top_person["Identity"]}
                </div>
                <p style="color:#94a3b8;">
                    {top_person["Phone Alerts"]} recorded alerts
                </p>
            </div>
            """, unsafe_allow_html=True)

        with right:
            st.bar_chart(
                phone_ranking.set_index("Identity")["Phone Alerts"]
            )

    else:
        st.info("No phone-use alerts recorded yet.")

    st.divider()


    # ---------- EMPLOYEE MOVEMENT ----------

    st.subheader("👥 Person Entry & Exit Records")

    movement_df = df[
        df["Activity"].isin(["ENTRY", "EXIT"])
    ].copy()

    if not movement_df.empty:

        movement_summary = (
            movement_df.groupby("Identity")
            .agg(
                Entries=("Activity", lambda x: (x == "ENTRY").sum()),
                Exits=("Activity", lambda x: (x == "EXIT").sum()),
                Latest_Movement=("Activity", "first"),
                Last_Seen=("Timestamp", "first")
            )
            .reset_index()
        )

        movement_summary["Last_Seen"] = (
            movement_summary["Last_Seen"].dt.strftime(
                "%d %b %Y, %I:%M:%S %p"
            )
        )

        movement_summary = movement_summary.rename(
            columns={
                "Identity": "Employee",
                "Latest_Movement": "Latest Movement",
                "Last_Seen": "Last Recorded Time"
            }
        )

        st.dataframe(
            movement_summary,
            use_container_width=True,
            hide_index=True
        )

    else:
        st.info("No entry or exit records available.")

    st.divider()    # ---------- RECENT ACTIVITY ----------

    st.subheader("🕒 Recent Activity")

    display_df = df.copy()

    display_df["Person ID"] = (
        display_df["Person ID"].astype(str)
    )

    display_df["Timestamp"] = (
        display_df["Timestamp"].dt.strftime(
            "%d %b %Y, %I:%M:%S %p"
        )
    )

    st.dataframe(
        display_df,
        use_container_width=True,
        hide_index=True
    )

    st.caption(
        "AI CCTV Monitoring System | Powered by YOLO + Python + SQLite"
    )


# ---------- RUN DASHBOARD ----------

dashboard_content()
