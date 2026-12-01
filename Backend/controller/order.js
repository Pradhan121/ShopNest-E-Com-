
const Cart = require("../models/cart");
const Order = require("../models/order");
const Product = require("../models/product");

// CREATE COD ORDER
exports.createOrder = async (req, res) => {
  const updatedProducts = [];

  try {
    const userId = req.user.id;

    const {
      fullName,
      phone,
      address,
      city,
      state,
      pincode,
      paymentMethod = "COD"
    } = req.body;

    // Online payment will be handled by Razorpay in Step 3
    if (paymentMethod !== "COD") {
      return res.status(400).json({
        status: "Fail",
        message: "Online payment will be available after Razorpay integration"
      });
    }

    // Validate delivery details
    if (!fullName || !phone || !address || !city || !state || !pincode) {
      return res.status(400).json({
        status: "Fail",
        message: "Please provide all delivery details"
      });
    }

    // Get user's cart
    const userCart = await Cart.findOne({ userId })
      .populate("items.productId");

    if (!userCart || userCart.items.length === 0) {
      return res.status(400).json({
        status: "Fail",
        message: "Cart is empty"
      });
    }

    // Validate cart products and quantities
    for (const item of userCart.items) {
      if (
        !item.productId ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1
      ) {
        return res.status(400).json({
          status: "Fail",
          message: "Cart contains an invalid product or quantity"
        });
      }

      if (
        !Number.isFinite(item.productId.price) ||
        item.productId.price < 0
      ) {
        return res.status(400).json({
          status: "Fail",
          message: "Invalid product price"
        });
      }

      if (
        !Number.isFinite(item.productId.stock) ||
        item.productId.stock < item.quantity
      ) {
        return res.status(400).json({
          status: "Fail",
          message: `${item.productId.title} is out of stock or has insufficient stock`
        });
      }
    }

    // Calculate total on backend
    const totalAmount = userCart.items.reduce(
      (total, item) =>
        total + item.productId.price * item.quantity,
      0
    );

    // Reduce stock safely
    for (const item of userCart.items) {
      const stockUpdate = await Product.updateOne(
        {
          _id: item.productId._id,
          stock: { $gte: item.quantity }
        },
        {
          $inc: { stock: -item.quantity }
        }
      );

      if (stockUpdate.modifiedCount !== 1) {
        throw new Error(
          `${item.productId.title} stock changed. Please try again.`
        );
      }

      updatedProducts.push({
        productId: item.productId._id,
        quantity: item.quantity
      });
    }

    // Create COD order
    const orderData = await Order.create({
      userId,
      products: userCart.items.map((item) => ({
        productId: item.productId._id,
        quantity: item.quantity
      })),
      fullName,
      phone,
      address,
      city,
      state,
      pincode,
      totalAmount,
      paymentMethod: "COD",
      paymentStatus: "Pending",
      orderStatus: "Pending"
    });

    // Clear cart after successful order creation
    userCart.items = [];
    await userCart.save();

    return res.status(201).json({
      status: "Success",
      message: "COD order placed successfully",
      data: orderData
    });

  } catch (err) {
    // Restore stock if order creation fails
    for (const item of updatedProducts) {
      await Product.updateOne(
        { _id: item.productId },
        { $inc: { stock: item.quantity } }
      );
    }

    return res.status(400).json({
      status: "Fail",
      message: err.message
    });
  }
};


// VIEW LOGGED-IN USER ORDERS
exports.viewOrder = async (req, res) => {
  try {
    const getOrder = await Order
      .find({ userId: req.user.id })
      .populate("products.productId")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      status: "Success",
      message: "Order data fetched",
      data: getOrder
    });

  } catch (err) {
    return res.status(400).json({
      status: "Fail",
      message: err.message
    });
  }
};


// CANCEL LOGGED-IN USER ORDER
exports.cancelOrder = async (req, res) => {
  try {
    const order = await Order.findOne({
      _id: req.params.id,
      userId: req.user.id
    });

    if (!order) {
      return res.status(404).json({
        status: "Fail",
        message: "Order not found"
      });
    }

    if (!["Pending", "Confirmed"].includes(order.orderStatus)) {
      return res.status(400).json({
        status: "Fail",
        message: "This order can no longer be cancelled"
      });
    }

    // Paid orders need a refund process.
    if (order.paymentStatus === "Paid") {
      return res.status(400).json({
        status: "Fail",
        message: "Paid order cancellation requires a refund process"
      });
    }

    // Restore product stock
    for (const item of order.products) {
      await Product.updateOne(
        { _id: item.productId },
        { $inc: { stock: item.quantity } }
      );
    }

    order.orderStatus = "Cancelled";
    await order.save();

    return res.status(200).json({
      status: "Success",
      message: "Order cancelled successfully",
      data: order
    });

  } catch (err) {
    return res.status(400).json({
      status: "Fail",
      message: err.message
    });
  }
};
