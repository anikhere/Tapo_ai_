
import streamlit as st
import pandas as pd
from Database.office import get_events

st.set_page_config(
    page_title="Nexora | AI CCTV",
    page_icon="📹",
    layout="wide"
)

# ---------- DARK THEME DESIGN ----------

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

.section {
    background: #121c2e;
    padding: 18px;
    border: 1px solid #26344d;
    border-radius: 12px;
}

div[data-testid="stDataFrame"] {
    border: 1px solid #26344d;
    border-radius: 10px;
}

.stCaption {
    color: #94a3b8;
}
</style>
""", unsafe_allow_html=True)



# ---------- HEADER ----------

st.title("📹 AI CCTV Monitoring")
st.caption("OFFICE INTELLIGENCE / ACTIVITY & SECURITY OVERVIEW")

st.divider()


@st.fragment(run_every="5s")
def dashboard_content():

    # LOAD DATABASE
    events = get_events()

    df = pd.DataFrame(
        events,
        columns=[
            "ID",
            "Person ID",
            "Activity",
            "Timestamp",
            "Confidence"
        ]
    )

    if df.empty:
        st.info("No activity records available yet.")
        return

    df["Timestamp"] = pd.to_datetime(
        df["Timestamp"], errors="coerce"
    )

    df = df.sort_values("Timestamp", ascending=False)

    # KEY METRICS
    total_entries = len(df[df["Activity"] == "ENTRY"])
    total_exits = len(df[df["Activity"] == "EXIT"])
    phone_alerts = len(df[df["Activity"] == "PHONE_USE"])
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

    # PHONE USAGE LEADERBOARD
    st.subheader("📱 Phone Alert Leaderboard")

    phone_df = df[df["Activity"] == "PHONE_USE"]

    if not phone_df.empty:

        phone_ranking = (
            phone_df.groupby("Person ID")
            .size()
            .reset_index(name="Phone Alerts")
            .sort_values("Phone Alerts", ascending=False)
        )

        phone_ranking["Person ID"] = phone_ranking["Person ID"].astype(str)

        top_person = phone_ranking.iloc[0]

        left, right = st.columns([1, 2])

        with left:
            st.markdown(f"""
            <div class="metric-card">
                <div class="metric-label">HIGHEST PHONE ALERTS</div>
                <div class="metric-value">ID {top_person["Person ID"]}</div>
                <p style="color:#94a3b8;">
                    {top_person["Phone Alerts"]} recorded alerts
                </p>
            </div>
            """, unsafe_allow_html=True)

        with right:
            st.bar_chart(
                phone_ranking.set_index("Person ID")["Phone Alerts"]
            )

    else:
        st.info("No phone-use alerts recorded yet.")

    st.divider()

    # EMPLOYEE MOVEMENT
    st.subheader("👥 Person Entry & Exit Records")

    movement_df = df[
        df["Activity"].isin(["ENTRY", "EXIT"])
    ].copy()

    if not movement_df.empty:

        movement_summary = (
            movement_df.groupby("Person ID")
            .agg(
                Total_Entries=("Activity", lambda x: (x == "ENTRY").sum()),
                Total_Exits=("Activity", lambda x: (x == "EXIT").sum()),
                Last_Activity=("Activity", "first"),
                Last_Seen=("Timestamp", "first")
            )
            .reset_index()
        )

        movement_summary = movement_summary.rename(columns={
            "Total_Entries": "Entries",
            "Total_Exits": "Exits",
            "Last_Activity": "Latest Movement",
            "Last_Seen": "Last Recorded Time"
        })

        movement_summary["Person ID"] = (
            movement_summary["Person ID"].astype(str)
        )

        movement_summary["Last Recorded Time"] = (
            movement_summary["Last Recorded Time"].dt.strftime(
                "%d %b %Y, %I:%M:%S %p"
            )
        )

        st.dataframe(
            movement_summary,
            use_container_width=True,
            hide_index=True
        )

    else:
        st.info("No entry or exit records available.")

    st.divider()

    # RECENT ACTIVITY
    st.subheader("🕒 Recent Activity")

    display_df = df.copy()

    display_df["Person ID"] = display_df["Person ID"].astype(str)

    display_df["Timestamp"] = display_df["Timestamp"].dt.strftime(
        "%d %b %Y, %I:%M:%S %p"
    )

    st.dataframe(
        display_df,
        use_container_width=True,
        hide_index=True
    )

    st.caption(
        "AI CCTV Monitoring System | Powered by YOLO + Python + SQLite"
    )


# RUN DASHBOARD
dashboard_content()
