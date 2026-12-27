const dispatchQueue = require("../config/queue");

const addDispatchJob = async (orderId) => {
    try {
        await dispatchQueue.add(
            "dispatch-order",
            { orderId: orderId.toString() },
            {
                jobId: `dispatch-${orderId}`
            }
        );

        console.log(`Dispatch job added for order: ${orderId}`);
    } catch (error) {
        console.error("Failed to add dispatch job:", error.message);
        throw error;
    }
};

module.exports = { addDispatchJob };